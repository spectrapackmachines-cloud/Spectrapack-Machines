import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {validFollowUpPush,hasQuotation} from '../src/lib/crm-followups';
import {canReceiveLeadPush} from '../src/lib/crm-push-policy';

async function main(){
  const db=new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;
      create table leads(id uuid primary key default gen_random_uuid(),name text default 'Synthetic customer',assigned_to text,status text default 'new',created_at timestamptz default now(),updated_at timestamptz default now(),next_follow_up_at timestamptz,last_modified_by text,last_modified_name text,last_modified_email text);
      create table lead_activities(id uuid primary key default gen_random_uuid(),lead_id uuid references leads(id),activity_type text,body text,actor_id text,actor_name text,actor_email text,metadata jsonb default '{}',created_at timestamptz default now());
      create function crm_assert_actor_access(text,boolean) returns void language plpgsql as $$begin if $1 not in ('employee-a','employee-b','owner') then raise exception 'Access denied' using errcode='42501';end if;end$$;`);
    await db.exec(readFileSync('supabase/migrations/20261201_crm_mobile_push.sql','utf8'));
    const migration=readFileSync('supabase/migrations/20261207_crm_followup_productivity.sql','utf8');
    await db.exec(migration);await db.exec(migration);
    const id=randomUUID(),other=randomUUID();
    await db.query("insert into leads(id,assigned_to,next_follow_up_at) values($1,'employee-a',now()-interval '1 minute'),($2,'employee-b',now()+interval '1 day')",[id,other]);
    assert.equal((await db.query<{n:number}>('select enqueue_crm_followups() n')).rows[0].n,1);
    assert.equal((await db.query<{n:number}>('select enqueue_crm_followups() n')).rows[0].n,0,'Repeated worker must not duplicate reminders');
    await db.query("update leads set assigned_to='employee-b' where id=$1",[id]);
    assert.equal((await db.query<{n:number}>('select enqueue_crm_followups() n')).rows[0].n,1,'Current assignee gets their own reminder');
    await db.query("update leads set status='won' where id=$1",[id]);
    assert.equal((await db.query<{n:number}>('select enqueue_crm_followups() n')).rows[0].n,0,'Closed leads do not enqueue');
    await db.query("update leads set assigned_to='employee-a',status='new',assigned_at=now()-interval '3 days' where id=$1",[id]);
    await db.query("update leads set assigned_at=now()-interval '3 days' where id=$1",[id]);
    await db.query("insert into lead_activities(lead_id,activity_type,actor_id,metadata,created_at) values($1,'communication_launch','employee-a','{\"contactConfirmed\":false}',now()),($1,'call','employee-a','{\"source\":\"employee_report\",\"contactConfirmed\":true}',date_trunc('day',now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'-interval '1 hour')",[id]);
    await db.query("update leads set status='quoted' where id=$1",[id]);
    const sent=(await db.query<{quotation_sent_at:Date}>('select quotation_sent_at from leads where id=$1',[id])).rows[0].quotation_sent_at;
    assert.ok(sent);
    await db.query("update leads set status='won' where id=$1",[id]);
    assert.equal(String((await db.query<{quotation_sent_at:Date}>('select quotation_sent_at from leads where id=$1',[id])).rows[0].quotation_sent_at),String(sent),'Quotation history survives won stage');
    const fresh=randomUUID();await db.query("insert into leads(id,assigned_to) values($1,'employee-a')",[fresh]);
    const progress=(await db.query<{v:any}>("select crm_employee_progress('employee-a',false) v")).rows[0].v;
    assert.equal(progress.assignedTotal,2);assert.equal(progress.assignedSinceLastContact,1);assert.equal(progress.contactedYesterday,1);assert.equal(progress.contactedToday,0);assert.equal(progress.lastContact.leadId,id);assert.equal(progress.yesterdayLastContact.leadId,id);assert.equal(progress.untouched,1);assert.equal(progress.won,1);assert.equal(progress.quotationsSent,1);
    const b=(await db.query<{v:any}>("select crm_employee_progress('employee-b',false) v")).rows[0].v;
    assert.equal(b.assignedTotal,1);assert.equal(b.lastContact,null);assert.equal(b.assignedSinceLastContact,null);
    await assert.rejects(db.query("select crm_employee_progress('revoked',false)"));
    const privileges=(await db.query<{allowed:boolean}>("select has_function_privilege('anon','crm_employee_progress(text,boolean)','execute') allowed")).rows[0];assert.equal(privileges.allowed,false);
    const due='2026-12-07T04:30:00Z',now=Date.parse(due)+1000,job={kind:'follow_up',follow_up_at:due};
    assert.equal(validFollowUpPush(job,{status:'new',next_follow_up_at:due},now),true);
    for(const lead of [{status:'won',next_follow_up_at:due},{status:'new',next_follow_up_at:null},{status:'new',next_follow_up_at:'2026-12-08T04:30:00Z'}])assert.equal(validFollowUpPush(job,lead,now),false);
    assert.equal(validFollowUpPush(job,{status:'new',next_follow_up_at:due},now-2000),false);
    assert.equal(validFollowUpPush(job,{status:'new',next_follow_up_at:due},now+86400000),false);
    assert.equal(canReceiveLeadPush({userId:'employee-a',role:'employee',active:true},{kind:'follow_up',assignee_id:'employee-a'},{assigned_to:'employee-b'}),false);
    assert.equal(canReceiveLeadPush({userId:'owner',role:'owner',active:true},{kind:'follow_up',assignee_id:'employee-a'},{assigned_to:'employee-a'}),false);
    assert.equal(hasQuotation({status:'won',quotationSentAt:due}),true);
    console.log('CRM follow-ups and productivity: SQL migration/rerun, deduplication, reassignment, closure, historical quotations, employee scope, IST yesterday, confirmed contacts and stale push rejection passed.');
  } finally{await db.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
