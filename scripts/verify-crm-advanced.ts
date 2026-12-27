import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {buildCrmOperations} from '../src/lib/crm-operations';
import {canReceiveLeadPush} from '../src/lib/crm-push-policy';
const now=Date.parse('2026-12-08T05:00:00Z'),member={userId:'staff',displayName:'Employee',role:'staff',active:true};
const row={id:randomUUID(),assigned_to:'staff',status:'quoted',next_follow_up_at:'2026-12-08T04:00:00Z',quotation_sent_at:'2026-12-07T04:00:00Z',created_at:'2026-12-01T04:00:00Z',last_contacted_at:null,estimated_value:50000};
const report=buildCrmOperations([row,{...row,id:randomUUID(),status:'won'},{...row,id:randomUUID(),status:'new',assigned_to:null,next_follow_up_at:null}],[member],['staff'],now);
assert.equal(report.overdue,1);assert.equal(report.unassigned,1);assert.equal(report.missingFollowUp,1);assert.equal(report.team[0].phoneAlerts,true);assert.equal(report.team[0].won,1);assert.equal(report.pipelineValue,100000);assert.equal(report.untouched48h,2);
for(const role of ['owner','admin','employee','staff'])assert.equal(canReceiveLeadPush({userId:'staff',role,active:true},{kind:'release',assignee_id:null},{assigned_to:null}),true);
assert.equal(canReceiveLeadPush({userId:'staff',role:'visitor',active:true},{kind:'release',assignee_id:null},{assigned_to:null}),false);
assert.equal(canReceiveLeadPush({userId:'staff',role:'staff',active:false},{kind:'release',assignee_id:null},{assigned_to:null}),false);
async function main(){const db=new PGlite();try{
 await db.exec('create role anon;create role authenticated;create role service_role;create table leads(id uuid primary key default gen_random_uuid(),assigned_to text);');
 await db.exec(readFileSync('supabase/migrations/20261201_crm_mobile_push.sql','utf8'));
 await db.exec("alter table crm_mobile_push_jobs drop constraint crm_mobile_push_jobs_kind_check;alter table crm_mobile_push_jobs add constraint crm_mobile_push_jobs_kind_check check(kind in ('new','assigned','follow_up')); ");
 const sql=readFileSync('supabase/migrations/20261208_crm_release_alerts.sql','utf8');await db.exec(sql);await db.exec(sql);
 await db.query("select enqueue_crm_release('dpl_test')");await db.query("select enqueue_crm_release('dpl_test')");
 assert.equal((await db.query<{n:number}>("select count(*)::int n from crm_mobile_push_jobs where kind='release'")).rows[0].n,1);
 const job=await db.query<{kind:string;lead_id:null;release_id:string}>('select * from claim_crm_mobile_push(null)');assert.equal(job.rows[0].kind,'release');assert.equal(job.rows[0].lead_id,null);assert.equal(job.rows[0].release_id,'dpl_test');
 await assert.rejects(db.query("select enqueue_crm_release('bad release')"));
 await assert.rejects(db.query("insert into crm_mobile_push_jobs(kind) values('new')"));
 const privileges=await db.query<{allowed:boolean}>("select has_function_privilege('anon','enqueue_crm_release(text)','execute') allowed");assert.equal(privileges.rows[0].allowed,false);
 console.log('Advanced CRM: team workload calculations, release audience, migration rerun, unique deployment announcements, nullable release targets, queue claims and anonymous restrictions passed.');
}finally{await db.close();}}
main().catch(e=>{console.error(e);process.exitCode=1;});
