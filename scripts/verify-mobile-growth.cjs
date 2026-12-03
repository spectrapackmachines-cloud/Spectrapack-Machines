const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const { PGlite } = require('@electric-sql/pglite');

require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);

async function databaseContracts() {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;
      create table admin_users(user_id uuid,active boolean,role text);
      create table leads(id uuid primary key default gen_random_uuid(),name text,email text,phone text,company text,machine_interest text,message text,source text,origin text,priority text,read boolean,utm_source text,utm_medium text,utm_campaign text,utm_content text);
      create table lead_activities(id uuid primary key default gen_random_uuid(),lead_id uuid references leads(id) on delete cascade,body text);
      create table crm_communications(id uuid primary key default gen_random_uuid(),lead_id uuid references leads(id) on delete cascade);
      create table meetings(id uuid primary key default gen_random_uuid(),lead_id uuid references leads(id) on delete set null);
      create table crm_provider_events(id uuid primary key default gen_random_uuid(),lead_id uuid references leads(id) on delete set null,body text);
      create table crm_work_events(id bigint generated always as identity,lead_id uuid references leads(id) on delete set null);
      create table crm_lead_email_notifications(lead_id uuid references leads(id) on delete cascade);`);
    const security = fs.readFileSync('supabase/migrations/20260906_crm_security_communications.sql','utf8');
    const start = security.indexOf('create or replace function public.crm_assert_actor_access');
    const end = security.indexOf('create or replace function public.crm_record_activity',start);
    await db.exec(security.slice(start,end));
    const ingestion = fs.readFileSync('supabase/migrations/20261018_crm_call_recordings.sql','utf8');
    await db.exec(ingestion.slice(ingestion.indexOf('-- Native Google Ads')));
    await db.exec(fs.readFileSync('supabase/migrations/20261126_ad_lead_recovery.sql','utf8'));
    const deletion = fs.readFileSync('supabase/migrations/20261127_developer_lead_deletion.sql','utf8');
    await db.exec(deletion); await db.exec(deletion);
    const query = async (sql,values=[]) => (await db.query(sql,values)).rows;
    const actor = '3cd938ee-757f-44be-839b-e4e86ad3a507';
    await query("insert into admin_users values($1,true,'owner')",[actor]);
    const payload = {name:'Delete contract customer',email:'synthetic@example.invalid',phone:'',company:'',machineInterest:'',message:'Synthetic'};
    const lead = (await query('select crm_ingest_external_lead($1,$2,$3::jsonb) id',['google-ads','delete-test-1',JSON.stringify(payload)]))[0].id;
    const other = (await query("insert into leads(name) values('Keep customer') returning id"))[0].id;
    await query("insert into lead_activities(lead_id,body) values($1,'private note'),($2,'keep note')",[lead,other]);
    for (const table of ['crm_communications','meetings','crm_provider_events','crm_work_events','crm_lead_email_notifications']) await query(`insert into ${table}(lead_id) values($1)`,[lead]);
    const event = [{provider:'google-ads',externalId:'delete-test-1',payload:{kind:'lead',lead:payload}}];
    await query('select crm_enqueue_ad_leads($1::jsonb)',[JSON.stringify(event)]);
    const remove = (name,who=actor) => query('select crm_permanently_delete_lead($1,$2,$3) id',[lead,name,who]);
    await assert.rejects(remove('Wrong customer'),error=>error.code==='22023');
    assert.equal((await query('select count(*)::int n from leads where id=$1',[lead]))[0].n,1,'Wrong confirmation must roll back');
    await query("update admin_users set role='employee' where user_id=$1",[actor]);
    await assert.rejects(remove(payload.name),error=>error.code==='42501');
    await query("update admin_users set role='owner',active=false where user_id=$1",[actor]);
    await assert.rejects(remove(payload.name),error=>error.code==='42501');
    await query('update admin_users set active=true where user_id=$1',[actor]);
    assert.equal((await remove(payload.name))[0].id,lead);
    assert.equal((await query('select count(*)::int n from leads'))[0].n,1);
    for (const table of ['lead_activities','crm_communications','crm_provider_events','crm_work_events','crm_lead_email_notifications']) assert.equal((await query(`select count(*)::int n from ${table} where lead_id=$1`,[lead]))[0].n,0,`${table} retained deleted lead data`);
    assert.equal((await query('select lead_id from meetings'))[0].lead_id,null,'Meeting remains unlinked');
    const tombstone = (await query('select * from crm_external_leads'))[0];
    assert.equal(tombstone.lead_id,null); assert(tombstone.deleted_at);
    const inbox = (await query('select * from crm_ad_lead_inbox'))[0];
    assert.equal(inbox.status,'processed'); assert.deepEqual(inbox.payload,{}); assert.equal(inbox.lead_id,null);
    assert.deepEqual((await query('select crm_enqueue_ad_leads($1::jsonb) ids',[JSON.stringify(event)]))[0].ids,[],'Webhook replay must be ignored');
    assert.equal((await query('select crm_ingest_external_lead($1,$2,$3::jsonb) id',['google-ads','delete-test-1',JSON.stringify(payload)]))[0].id,null,'Historical importer must not recreate deletion');
    assert.equal((await query('select * from crm_claim_ad_leads(null,1)')).length,0);
    await assert.rejects(remove(payload.name),error=>error.code==='P0002');
    for (const role of ['anon','authenticated']) assert.equal((await query("select has_function_privilege($1,'crm_permanently_delete_lead(uuid,text,text)','execute') allowed",[role]))[0].allowed,false);
    assert.equal((await query("select has_function_privilege('service_role','crm_permanently_delete_lead(uuid,text,text)','execute') allowed"))[0].allowed,true);
    console.log('PASS database: transactional hard deletion, confirmation, revoked/staff denial, cascades, replay suppression, unrelated lead/booking retention, RPC privileges, idempotent migration.');
  } finally { await db.close(); }
}

async function providerContracts() {
  const load = Module._load;
  Module._load = function(request,parent,isMain) {
    if(request==='server-only')return {};
    if(request==='next/cache')return {unstable_cache:fn=>fn};
    if(request==='./runtime-config' && parent?.filename.endsWith('growth-live.ts'))return {getSiteOrigin:()=> 'https://spectrapackmachines.com'};
    return load.call(this,request,parent,isMain);
  };
  const policy = require('../src/lib/growth-live-policy.ts');
  assert.equal(policy.optionalMetric(undefined),null); assert.equal(policy.optionalMetric('0'),0);
  for(const value of [-1,'bad',Infinity,true,{},NaN])assert.throws(()=>policy.optionalMetric(value));
  assert.equal(policy.currencyDivisor('INR'),100);assert.equal(policy.currencyDivisor('JPY'),1);assert.equal(policy.currencyDivisor('BHD'),100);assert.equal(policy.currencyDivisor('COP'),1);assert.equal(policy.currencyDivisor('HUF'),1);assert.throws(()=>policy.currencyDivisor('KWD'));
  assert.equal(policy.googleReach({uniqueUsers:'0',uniqueUsersInfo:{reachMetricStates:['PRIVACY_SUPPRESSION']}}).reach,null);
  assert.equal(policy.googleReach({uniqueUsers:'10'}).reach,10);
  assert.deepEqual(policy.reportPeriod('Asia/Kolkata',28,new Date('2026-11-27T20:00:00Z')),{since:'2026-11-01',until:'2026-11-28'});
  for(const key of ['GOOGLE_ADS_CUSTOMER_ID','GOOGLE_ADS_CLIENT_ID','GOOGLE_ADS_CLIENT_SECRET','GOOGLE_ADS_REFRESH_TOKEN','META_AD_ACCOUNT_ID','META_ADS_ACCESS_TOKEN','META_GRAPH_VERSION'])process.env[key] = key==='GOOGLE_ADS_CUSTOMER_ID'?'1234567890':key==='META_AD_ACCOUNT_ID'?'123456':key==='META_GRAPH_VERSION'?'v27.0':'private-test-token';
  const originalFetch = global.fetch; let metaFailure=false, searchFailure=false, billingFailure=false, suppressReach=false;
  const calls=[];
  global.fetch = async (url,init={}) => {
    const target=new URL(url); calls.push({url:String(url),init});
    let body={};
    if(target.hostname==='oauth2.googleapis.com')body={access_token:'private-access-token'};
    else if(target.hostname==='googleads.googleapis.com') {
      const q=JSON.parse(init.body).query;
      if(q.includes('customer.descriptive_name'))body=[{results:[{customer:{descriptiveName:'Test Google',currencyCode:'INR',timeZone:'Asia/Kolkata'}}]}];
      else if(q.includes('unique_users'))body=[{results:[{metrics:{uniqueUsers:'350',uniqueUsersInfo:{reachMetricStates:suppressReach?['PRIVACY_SUPPRESSION']:[]}}}]}];
      else body=[{results:[{metrics:{costMicros:'125500000',impressions:'400',clicks:'12',conversions:2}}]}];
    } else if(target.hostname==='graph.facebook.com') {
      if(metaFailure || (billingFailure && target.search.includes('is_prepay_account')))return new Response('{}',{status:403});
      if(target.pathname.endsWith('/insights')) {assert.equal(target.searchParams.get('level'),'account');assert.equal(target.searchParams.has('time_increment'),false);body={data:[{spend:'23.50',impressions:'150',clicks:'3',reach:'110',actions:[{action_type:'lead',value:'2'}]}]};}
      else if(target.search.includes('is_prepay_account'))body={balance:'12000',spend_cap:'500000',amount_spent:'100000',is_prepay_account:true};
      else body={name:'Test Meta',currency:'INR',timezone_name:'Asia/Kolkata'};
    } else if(target.pathname.includes('searchAnalytics/query')) {
      if(searchFailure)return new Response('{}',{status:403});
      const input=JSON.parse(init.body);
      body={rows:[{...(input.dimensions.length?{keys:['band sealer']}:{ }),clicks:5,impressions:50,ctr:0.1,position:4.2}]};
    } else if(target.pathname.includes('runPagespeed'))body={lighthouseResult:{fetchTime:new Date().toISOString(),categories:{performance:{score:.8},seo:{score:.9},accessibility:{score:1}},audits:{}}};
    else if(target.pathname==='/')body='<title>Test</title><script type="application/ld+json">{"@type":"Organization"}</script>';
    else if(target.pathname==='/robots.txt')body='User-agent: *\nAllow: /';
    else if(target.pathname==='/llms.txt')body='# Spectra';
    else if(target.pathname==='/sitemap.xml')body='<urlset></urlset>';
    else throw new Error('Unexpected network destination');
    return new Response(typeof body==='string'?body:JSON.stringify(body),{status:200});
  };
  try {
    const {getLiveGrowth}=require('../src/lib/growth-live.ts');
    const report=await getLiveGrowth();
    assert.equal(report.google.data.spend,125.5); assert.equal(report.google.data.reach,350);
    assert.equal(report.meta.data.spend,23.5); assert.equal(report.meta.data.reach,110);
    assert.equal(report.meta.data.balanceDue,120); assert.equal(report.meta.data.capRemaining,4000);
    assert.equal(report.meta.data.availableFunds,null,'Prepay flag must not turn debt into funds');
    assert.equal(report.google.data.availableFunds,null);
    assert.equal(report.search.data.clicks,5);assert.equal(report.search.data.queries[0].query,'band sealer');
    assert.equal(report.pagespeed.data.seo,90);assert.equal(report.geo.data.checks.every(row=>row.ok),true);
    assert.equal(JSON.stringify(report).includes('private-test-token'),false);assert.equal(JSON.stringify(report).includes('private-access-token'),false);
    metaFailure=true;searchFailure=true;suppressReach=true;
    const partial=await getLiveGrowth();assert.equal(partial.meta.status,'error');assert.equal(partial.meta.data,null);assert.equal(partial.search.status,'error');assert.equal(partial.google.status,'connected');assert.equal(partial.google.data.reach,null);
    metaFailure=false;billingFailure=true;
    const withoutBilling=await getLiveGrowth();assert.equal(withoutBilling.meta.status,'connected');assert.equal(withoutBilling.meta.data.balanceDue,null);assert.equal(withoutBilling.meta.data.spend,23.5);
    for(const call of calls)assert.equal(call.init.redirect,'error');
    console.log('PASS providers: account-level deduplicated reach, suppressed/missing metrics, micros/minor currency units, billing failure isolation, free SEO/GEO adapters, secret redaction.');
  } finally {global.fetch=originalFetch;Module._load=load;}
}

async function routeContracts() {
  const load=Module._load;
  let identity='employee',unlocked=false,trusted=true,rpcCalls=0,sqlError=null,quota=false;
  const {NextRequest,NextResponse}=require('next/server');
  const lead='17c92484-d7ef-43a3-88f1-6e9bd168c11e';
  Module._load=function(request,parent,isMain){
    const mocks={
      'next-auth':{getServerSession:async()=>identity?{user:{id:identity}}:null},
      '@/lib/auth-options':{authOptions:{}},
      '@/lib/admin-auth':{getAdminRequestContext:async()=>null},
      '@/lib/crm':{updateCrmLead:async()=>null},
      '@/lib/developer-access':{getDeveloperAccess:async session=>({allowed:session?.user?.id==='developer'})},
      '@/lib/developer-pin':{getDeveloperPinState:async()=>({available:true,configured:true}),isDeveloperPinUnlocked:async()=>unlocked},
      '@/lib/supabase':{getSupabaseAdmin:()=>({rpc:(name,args)=>{rpcCalls++;assert.equal(name,'crm_permanently_delete_lead');assert.equal(args.p_actor_id,'developer');return {abortSignal:async()=>({data:sqlError?null:lead,error:sqlError})};}})},
      '@/lib/crm-policy':{isCrmUuid:value=>/^[0-9a-f-]{36}$/.test(value)},
      '@/lib/crm-http':{crmHeaders:()=>({'Cache-Control':'private, no-store',Vary:'Cookie'}),isTrustedCrmMutation:()=>trusted,crmOriginResponse:()=>NextResponse.json({error:'Origin denied'},{status:403}),readCrmInput:request=>request.json(),crmErrorResponse:()=>NextResponse.json({error:'Unavailable'},{status:503}),crmUnauthorizedResponse:()=>NextResponse.json({error:'Sign in'},{status:401})},
      '@/lib/rate-limit':{enforceMappedRateLimit:async()=>({limitedResponse:quota?NextResponse.json({error:'Rate limited'},{status:429}):null})},
    };
    if(Object.hasOwn(mocks,request))return mocks[request];
    return load.call(this,request,parent,isMain);
  };
  try{
    const {DELETE}=require('../src/app/api/crm/leads/[id]/route.ts');
    const remove=(body={confirmation:'Preview customer'},id=lead)=>DELETE(new NextRequest('http://localhost/api/crm/leads/'+id,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),{params:{id}});
    for(identity of [null,'employee','admin','another-owner'])assert.equal((await remove()).status,403);
    assert.equal(rpcCalls,0);
    identity='developer';assert.equal((await remove()).status,423);assert.equal(rpcCalls,0);
    unlocked=true;trusted=false;assert.equal((await remove()).status,403);assert.equal(rpcCalls,0);trusted=true;
    assert.equal((await remove({})).status,400);assert.equal((await remove({confirmation:'Preview customer'},'bad')).status,400);assert.equal(rpcCalls,0);
    quota=true;assert.equal((await remove()).status,429);assert.equal(rpcCalls,0);quota=false;
    for(const [code,status]of [['P0002',404],['22023',409],['42501',403],['PGRST202',503]]){sqlError={code};assert.equal((await remove()).status,status);}
    sqlError=null;const response=await remove();assert.equal(response.status,200);assert.deepEqual(await response.json(),{deleted:true,id:lead});assert.match(response.headers.get('cache-control'),/no-store/);
    console.log('PASS delete route: unauthenticated/staff/admin/other-owner denial, developer PIN, origin check, rate limit, exact confirmation input, database errors, verified success and private responses.');
  }finally{Module._load=load;}
}

(async()=>{await databaseContracts();await providerContracts();await routeContracts();})().catch(error=>{console.error(error);process.exitCode=1;});
