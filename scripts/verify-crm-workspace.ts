import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { crmArrival,crmArrivalLabel,crmDateKey,crmDateRange,crmMatchesDate,crmSource,crmInterest,crmRequirement,buildCrmInsights,crmLeadShareText,canShareCrmLead } from '../src/lib/crm-presentation';
import { normalizeLeadAttribution } from '../src/lib/lead-attribution';
import { canReceiveLeadPush } from '../src/lib/crm-push-policy';
import type { CrmLead } from '../src/lib/crm-types';

const lead:CrmLead={id:randomUUID(),name:'Test enquiry',company:'Example company',phone:'+919876543210',email:'enquiry@example.invalid',productId:'',categoryId:'',machineInterest:'',message:'Meta lead form example; submitted 2026-11-30T20:00:00+0000; ad 123.\ninterest level: Very Interested\nwhich machine do you need: Web sealer',source:'meta-lead-ad',origin:'import',read:false,status:'new',temperature:null,priority:'high',assignedTo:'employee-a',assigneeName:'Employee A',createdBy:'',creatorName:'',nextFollowUpAt:null,firstContactedAt:null,lastContactedAt:null,lastActivityAt:null,estimatedValue:null,createdAt:'2026-12-01T04:00:00Z',updatedAt:'2026-12-01T04:00:00Z',attribution:normalizeLeadAttribution({})};
const now=new Date('2026-12-01T05:00:00Z');
assert.equal(crmSource(lead),'meta-ads','Native Meta capture overrides missing attribution');
assert.equal(crmSource({...lead,source:'google-ads-lead-form'}),'google-ads');
assert.equal(crmSource({...lead,source:'contact',attribution:normalizeLeadAttribution({utmSource:'google',utmMedium:'organic'})}),'google-organic');
assert.equal(crmSource({...lead,source:'staff-phone'}),'staff-phone');
assert.equal(crmDateKey('2026-11-30T18:29:59Z'),'2026-11-30');
assert.equal(crmDateKey('2026-11-30T18:30:00Z'),'2026-12-01');
assert.equal(crmArrival(lead),'2026-11-30T20:00:00.000Z');
assert.match(crmArrivalLabel(lead),/1 Dec 2026.*IST/);
assert.deepEqual(crmDateRange({period:'week',from:'',to:''},now),{from:'2026-11-30',to:'2026-12-01'});
assert.deepEqual(crmDateRange({period:'lastWeek',from:'',to:''},new Date('2026-12-06T16:00:00Z')),{from:'2026-11-23',to:'2026-11-29'});
assert.deepEqual(crmDateRange({period:'week',from:'',to:''},new Date('2026-12-06T18:30:00Z')),{from:'2026-12-07',to:'2026-12-07'});
assert.equal(crmMatchesDate(lead,{period:'today',from:'',to:''},now),true);
assert.equal(crmMatchesDate(lead,{period:'custom',from:'2026-11-29',to:'2026-11-30'},now),false);
assert.equal(crmInterest(lead),'Very interested');
assert.equal(crmInterest({...lead,message:'interest level: Somewhat Interested'}),'Interested');
assert.equal(crmInterest({...lead,message:'interest level: Not interested'}),'Exploring');
assert.equal(crmInterest({...lead,message:'Please call; very interested customer.'}),'','Free text/priority must not invent customer-submitted interest');
assert.equal(crmInterest({...lead,message:'machine interest: Shrink tunnel'}),'');
assert.equal(crmRequirement(lead),'Web sealer');
assert.equal(crmRequirement({...lead,message:'interest level: Very Interested'}),'Requirement not specified');
const insights=buildCrmInsights([lead,{...lead,id:randomUUID(),source:'google-ads-lead-form',createdAt:'2026-11-30T12:00:00Z',message:'',machineInterest:'Filler'}],now);
assert.equal(insights.today,1);assert.equal(insights.week,2);assert.equal(insights.veryInterested,1);assert.equal(insights.sources.find(source=>source.source==='meta-ads')?.today,1);
assert.equal(canShareCrmLead({role:'employee',canManageTeam:false}),false);
assert.equal(canShareCrmLead({role:'employee',canManageTeam:true}),false);
assert.equal(canShareCrmLead({role:'admin',canManageTeam:true}),true);
assert.equal(canShareCrmLead({role:'owner',canManageTeam:true}),true);
const share=crmLeadShareText(lead);for(const value of [lead.name,lead.company,lead.phone,lead.email,'Meta Ads','Web sealer','Very interested','Employee A',lead.message,lead.id])assert.ok(share.includes(value),`Missing share field: ${value}`);
for(const role of ['owner','admin','superadmin'])assert.equal(canReceiveLeadPush({userId:'admin',role,active:true},{kind:'new',assignee_id:null},{assigned_to:null}),true);
assert.equal(canReceiveLeadPush({userId:'employee-a',role:'employee',active:true},{kind:'new',assignee_id:null},{assigned_to:null}),false);
assert.equal(canReceiveLeadPush({userId:'employee-a',role:'employee',active:true},{kind:'assigned',assignee_id:'employee-a'},{assigned_to:'employee-a'}),true);
assert.equal(canReceiveLeadPush({userId:'employee-a',role:'employee',active:true},{kind:'assigned',assignee_id:'employee-a'},{assigned_to:'employee-b'}),false,'Reassignment revokes old employee delivery');
assert.equal(canReceiveLeadPush({userId:'admin',role:'admin',active:false},{kind:'new',assignee_id:null},{assigned_to:null}),false);

async function sql() {
  const db=new PGlite();
  try {
    await db.exec('create role anon;create role authenticated;create role service_role;create table public.leads(id uuid primary key default gen_random_uuid(),assigned_to text);');
    const migration=readFileSync('supabase/migrations/20261201_crm_mobile_push.sql','utf8');
    await db.exec(migration);await db.exec(migration);
    const id=randomUUID();await db.query('insert into public.leads(id) values($1)',[id]);
    const first=await db.query<{id:string;kind:string;claim_token:string}>('select * from public.claim_crm_mobile_push($1)',[id]);
    assert.equal(first.rows.length,1);assert.equal(first.rows[0].kind,'new');assert.ok(first.rows[0].claim_token);
    assert.equal((await db.query('select * from public.claim_crm_mobile_push($1)',[id])).rows.length,0,'Locked jobs must not be claimed twice');
    await db.query("update public.crm_mobile_push_jobs set status='sent' where id=$1",[first.rows[0].id]);
    await db.query('update public.leads set assigned_to=$1 where id=$2',['employee-a',id]);
    assert.equal((await db.query<{kind:string}>("select * from public.claim_crm_mobile_push($1)",[id])).rows[0].kind,'assigned');
    await db.query('update public.leads set assigned_to=$1 where id=$2',['employee-a',id]);
    assert.equal((await db.query<{count:number}>('select count(*)::int as count from public.crm_mobile_push_jobs')).rows[0].count,2,'Unchanged assignment must not notify twice');
    await db.exec('set role authenticated;');
    await assert.rejects(db.query('select * from public.crm_mobile_devices'),/permission denied/);
    await assert.rejects(db.query('select * from public.claim_crm_mobile_push(null)'),/permission denied/);
    await db.exec('reset role;');await db.query('delete from public.leads where id=$1',[id]);
    assert.equal((await db.query('select * from public.crm_mobile_push_jobs')).rows.length,0,'Lead deletion removes pending alerts');
  }finally{await db.close();}
}
sql().then(()=>console.log('CRM source, IST boundaries, interest evidence, sharing permissions, notification scope, SQL queue and RLS checks passed.')).catch(error=>{console.error(error);process.exitCode=1;});
