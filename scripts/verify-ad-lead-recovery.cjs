const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const Module=require('node:module');
const {PGlite}=require('@electric-sql/pglite');

async function sqlContracts() {
 const db=new PGlite();
 try {
  await db.exec(`create role anon;create role authenticated;create role service_role;
   create table public.leads(id uuid primary key default gen_random_uuid(),name text,email text,phone text,company text,machine_interest text,message text,source text,origin text,priority text,read boolean,utm_source text,utm_medium text,utm_campaign text,utm_content text);`);
  const original=fs.readFileSync('supabase/migrations/20261018_crm_call_recordings.sql','utf8');
  await db.exec(original.slice(original.indexOf('-- Native Google Ads')));
  const migration=fs.readFileSync('supabase/migrations/20261126_ad_lead_recovery.sql','utf8');
  await db.exec(migration);await db.exec(migration);
  const query=async(sql,params=[]) => (await db.query(sql,params)).rows;
  const payload={kind:'lead',lead:{name:'Test enquiry',email:'test@example.invalid',phone:'',company:'',machineInterest:'',campaignId:'123',formId:'456',message:'Offline test'}};
  const events=[{provider:'google-ads',externalId:'test-external-1',payload}];
  const enqueue=()=>query('select crm_enqueue_ad_leads($1::jsonb) ids',[JSON.stringify(events)]);
  const first=(await enqueue())[0].ids[0];
  assert.equal((await enqueue())[0].ids[0],first,'Repeated delivery must use the same inbox record');
  assert.equal((await query('select count(*)::int n from crm_ad_lead_inbox'))[0].n,1);
  let job=(await query('select * from crm_claim_ad_leads(null,1)'))[0];
  assert.equal((await query('select * from crm_claim_ad_leads(null,1)')).length,0,'Active lease must not be claimed twice');
  assert.equal((await query('select crm_finish_ad_lead($1,$2,null) ok',[first,crypto.randomUUID()]))[0].ok,false,'Unknown claim token must not finish a job');
  assert.equal((await query('select crm_finish_ad_lead($1,$2,null) ok',[first,job.claim_token]))[0].ok,true);
  assert.equal((await query('select * from crm_claim_ad_leads(null,1)')).length,0,'Failed jobs must respect backoff');
  await query("update crm_ad_lead_inbox set next_attempt_at=now()-interval '1 minute'");
  job=(await query('select * from crm_claim_ad_leads(null,1)'))[0];const stale=job.claim_token;
  await query("update crm_ad_lead_inbox set locked_until=now()-interval '1 minute'");
  job=(await query('select * from crm_claim_ad_leads(null,1)'))[0];
  assert.notEqual(job.claim_token,stale);
  assert.equal((await query('select crm_finish_ad_lead($1,$2,null) ok',[first,stale]))[0].ok,false,'Expired worker must not overwrite a new lease');
  const ingest=()=>query('select crm_ingest_external_lead($1,$2,$3::jsonb) id',['google-ads','test-external-1',JSON.stringify(payload.lead)]);
  const lead=(await ingest())[0].id;
  assert.equal((await ingest())[0].id,lead,'A CRM commit followed by lost acknowledgement must remain idempotent');
  assert.equal((await query('select count(*)::int n from leads'))[0].n,1);
  await query('select crm_finish_ad_lead($1,$2,$3)',[first,job.claim_token,lead]);
  await enqueue();
  const complete=(await query('select status,payload from crm_ad_lead_inbox where id=$1',[first]))[0];
  assert.equal(complete.status,'processed');assert.deepEqual(complete.payload,{},'Processed contact payload must be cleared');
  assert.equal((await query('select * from crm_claim_ad_leads(null,1)')).length,0,'Replay must not reopen completed jobs');
  const lease=(await query("select * from crm_claim_lead_recovery('meta-ads')"))[0];
  assert.equal((await query("select * from crm_claim_lead_recovery('meta-ads')")).length,0);
  await query('select crm_finish_lead_recovery($1,$2,$3::jsonb,true)',['meta-ads',lease.claim_token,JSON.stringify('saved-cursor')]);
  await query("update crm_lead_recovery_state set next_attempt_at=now()-interval '1 minute'");
  const retry=(await query("select * from crm_claim_lead_recovery('meta-ads')"))[0];
  await query('select crm_finish_lead_recovery($1,$2,null,false)',['meta-ads',retry.claim_token]);
  assert.equal((await query("select cursor from crm_lead_recovery_state where provider='meta-ads'"))[0].cursor,'saved-cursor','Provider outage must retain the last durable checkpoint');
  await db.exec('set role authenticated');
  await assert.rejects(()=>enqueue(),/permission denied/);
  await assert.rejects(()=>query('select * from crm_ad_lead_inbox'),/permission denied/);
  await db.exec('reset role');
  await assert.rejects(()=>query('select crm_enqueue_ad_leads(null)'),/Invalid lead batch/);
  console.log('PostgreSQL: inbox replay, backoff, crashed/stale workers, CRM idempotency, payload cleanup, recovery checkpoints and private access passed.');
 }finally{await db.close();}
}
async function webhookContracts() {
 require('tsx/cjs');
 const realLoad=Module._load;
 let handler=()=>{throw Error('Unexpected database call');};
 const builder=value=>{const promise=Promise.resolve(value);promise.abortSignal=()=>promise;return promise;};
 const fakeDb={rpc:(name,args)=>builder(handler(name,args)),from:()=>({select(){return this;},eq(){return this;},abortSignal(){return this;},maybeSingle:()=>Promise.resolve({data:null,error:null})})};
 Module._load=function(request,parent,isMain){if(request==='server-only')return {};if((request==='./supabase'||request==='@/lib/supabase')&&parent?.filename?.includes('src'))return {getSupabaseAdmin:()=>fakeDb};return realLoad.apply(this,arguments);};
 try {
  const {googleWebhookLead,googleApiLead}=require('../src/lib/ad-lead-payloads.ts');
  const {NextRequest}=require('next/server');
  const google=require('../src/app/api/webhooks/google-ads/leads/route.ts');
  const meta=require('../src/app/api/webhooks/meta-leads/route.ts');
  const {processAdLeadInbox}=require('../src/lib/ad-lead-inbox.ts');
  process.env.GOOGLE_ADS_LEAD_WEBHOOK_KEY='offline-test-key';process.env.META_APP_SECRET='offline-meta-secret';process.env.META_LEAD_PAGE_ID='100';
  const payload={lead_id:'test-1',google_key:'offline-test-key',campaign_id:'123',form_id:'456',user_column_data:[{column_id:'FULL_NAME',string_value:'Test enquiry'},{column_id:'EMAIL',string_value:'test@example.invalid'}]};
  const api={leadFormSubmissionData:{id:'test-1',campaign:'customers/1/campaigns/123',asset:'customers/1/assets/456',leadFormSubmissionFields:[{fieldType:'FULL_NAME',fieldValue:'Test enquiry'},{fieldType:'EMAIL',fieldValue:'test@example.invalid'}]}};
  assert.deepEqual(googleApiLead(api).lead,googleWebhookLead(payload),'Webhook and recovery must map the same provider lead consistently');
  assert.equal(googleWebhookLead({...payload,user_column_data:[{column_id:'PHONE_NUMBER',string_value:'+919876543210'}]}).phone,'+919876543210','A form without a name must not lose a valid contact');
  const req=(body)=>new NextRequest('https://test.invalid/api/webhooks/google-ads/leads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  let calls=[];
  handler=(name,args)=>{calls.push({name,args});return name==='crm_enqueue_ad_leads'?{data:['00000000-0000-4000-8000-000000000001'],error:null}:{data:null,error:{message:'temporary outage'}};};
  assert.equal((await google.POST(req({...payload,google_key:'wrong'}))).status,403);assert.equal(calls.length,0);
  assert.equal((await google.POST(req(payload))).status,200,'Persisted events must survive an unavailable immediate worker');
  assert.ok(calls.some(c=>c.name==='crm_enqueue_ad_leads'));assert.ok(!JSON.stringify(calls).includes('offline-test-key'),'Webhook credential must never be persisted');
  handler=()=>({data:null,error:{message:'database unavailable'}});
  assert.equal((await google.POST(req(payload))).status,503,'Uncommitted events must request provider redelivery');
  const body=JSON.stringify({object:'page',entry:[{id:'100',changes:[{field:'leadgen',value:{leadgen_id:'999'}}]}]});
  const signature='sha256='+crypto.createHmac('sha256',process.env.META_APP_SECRET).update(body).digest('hex');
  const metaReq=sig=>new NextRequest('https://test.invalid/api/webhooks/meta-leads',{method:'POST',headers:{'x-hub-signature-256':sig},body});
  calls=[];handler=(name,args)=>{calls.push({name,args});return name==='crm_enqueue_ad_leads'?{data:['00000000-0000-4000-8000-000000000001'],error:null}:{data:null,error:{message:'worker unavailable'}};};
  assert.equal((await meta.POST(metaReq('invalid'))).status,403);assert.equal(calls.length,0);
  assert.equal((await meta.POST(metaReq(signature))).status,200);assert.equal(calls[0].args.p_events[0].payload.kind,'meta-reference');
  let claimed=false;const claimToken=crypto.randomUUID();calls=[];
  handler=(name,args)=>{calls.push({name,args});if(name==='crm_claim_ad_leads'){if(claimed)return {data:[],error:null};claimed=true;return {data:[{id:'job',provider:'google-ads',external_id:'test-1',payload:{kind:'lead',lead:googleWebhookLead(payload)},claim_token:claimToken}],error:null};}if(name==='crm_ingest_external_lead')return {data:null,error:{message:'network timeout'}};if(name==='crm_finish_ad_lead')return {data:true,error:null};throw Error('Unexpected RPC');};
  const result=await processAdLeadInbox({limit:1});assert.equal(result.pending,1);assert.equal(calls.find(c=>c.name==='crm_finish_ad_lead').args.p_lead_id,null);
  const realFetch=global.fetch;
  process.env.META_LEADS_ACCESS_TOKEN='offline-token';process.env.META_GRAPH_VERSION='v26.0';
  try {
   for(const enrichmentFails of [false,true]) {
    calls=[];
    handler=(name,args)=>{calls.push({name,args});if(name==='crm_claim_ad_leads')return {data:[{id:'meta-job',provider:'meta-ads',external_id:'999',payload:{kind:'meta-reference',pageId:'100',leadId:'999'},claim_token:claimToken}],error:null};if(name==='crm_ingest_external_lead')return {data:'00000000-0000-4000-8000-000000000003',error:null};if(name==='crm_finish_ad_lead')return {data:true,error:null};throw Error('Unexpected RPC');};
    global.fetch=async(input)=>{const path=new URL(String(input)).pathname;let body;if(path.endsWith('/me/accounts'))body={data:[{id:'100',access_token:'offline-page-token'}]};else if(path.endsWith('/999'))body={id:'999',form_id:'777',ad_id:'555',field_data:[{name:'email',values:['test@example.invalid']}]};else if(path.endsWith('/555')){if(enrichmentFails)throw Error('Optional campaign lookup unavailable');body={campaign_id:'123',campaign:{name:'Offline campaign'}};}else throw Error('Unexpected external request');return new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json'}});};
    const processed=await processAdLeadInbox({limit:1});assert.equal(processed.processed,1);assert.equal(processed.pending,0);
    assert.equal(calls.find(c=>c.name==='crm_ingest_external_lead').args.p_lead.campaignId,enrichmentFails?'':'123');
   }
  } finally {global.fetch=realFetch;}
  console.log('Webhooks: authentication, durable acknowledgement, worker outage, database redelivery, credential stripping and Google recovery mapping passed.');
  console.log('Meta campaign attribution is retained; unavailable optional enrichment never blocks a lead.');
 }finally{Module._load=realLoad;}
}
(async()=>{await sqlContracts();await webhookContracts();})().catch(error=>{console.error(error);process.exitCode=1;});
