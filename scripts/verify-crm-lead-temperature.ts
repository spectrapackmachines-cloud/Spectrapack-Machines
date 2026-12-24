import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { createClient } from '@supabase/supabase-js';
import { applyCrmLeadScope, canAccessCrmLead } from '../src/lib/crm-policy';
import { canReceiveLeadPush } from '../src/lib/crm-push-policy';
import { validFollowUpPush } from '../src/lib/crm-followups';
import { isLeadTemperature, leadTemperatureRank, matchesLeadTemperature, type LeadTemperature } from '../src/lib/lead-temperature';

const employee = { userId: randomUUID(), canViewAllLeads: false, role: 'employee', active: true };
const admin = { userId: randomUUID(), canViewAllLeads: true, role: 'admin', active: true };
type QueryLead = { id: string; name: string; assigned_to: string | null; temperature: LeadTemperature | null };
type QueryActivity = { id: string; lead_id: string };
type QueryDatabase = {
  public: {
    Tables: {
      leads: { Row: QueryLead; Insert: Partial<QueryLead>; Update: Partial<QueryLead>; Relationships: [] };
      lead_activities: {
        Row: QueryActivity; Insert: Partial<QueryActivity>; Update: Partial<QueryActivity>;
        Relationships: [{ foreignKeyName: 'lead_activities_lead_id_fkey'; columns: ['lead_id']; isOneToOne: false; referencedRelation: 'leads'; referencedColumns: ['id'] }];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
for (const temperature of [null, 'hot', 'warm', 'cold', 'bogus']) {
  const row = { assigned_to: employee.userId, temperature };
  assert.equal(canAccessCrmLead(employee, row), temperature !== 'bogus');
  assert.equal(canAccessCrmLead(admin, row), true);
  assert.equal(canAccessCrmLead({ ...employee, userId: 'someone-else' }, row), false);
  assert.equal(canReceiveLeadPush(employee, { kind: 'assigned', assignee_id: employee.userId }, row), temperature !== 'bogus');
}
const temperatures: Array<LeadTemperature | null> = ['bogus', null, 'cold', 'hot', 'warm'];
assert.deepEqual(temperatures.sort((a, b) => leadTemperatureRank(a) - leadTemperatureRank(b)), ['hot', 'warm', 'cold', null, 'bogus']);
for (const value of ['hot', 'warm', 'cold', 'bogus']) assert.equal(isLeadTemperature(value), true);
for (const value of ['', 'HOT', 'spam', {}, null]) assert.equal(isLeadTemperature(value), false);
assert.equal(matchesLeadTemperature({ temperature: null }, 'unclassified'), true);
assert.equal(matchesLeadTemperature({ temperature: 'hot' }, 'warm'), false);
assert.equal(validFollowUpPush({ kind: 'follow_up', follow_up_at: new Date().toISOString() }, { temperature: 'bogus' }), false);

async function main() {
  // Exercise the real Supabase query builder without any network or live data.
  const requests: URL[] = [];
  const client = createClient<QueryDatabase>('http://127.0.0.1:1', 'synthetic-key', {
    auth: { persistSession: false }, global: { fetch: async input => {
      requests.push(new URL(String(input)));
      return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json', 'Content-Range': '0-0/0' } });
    } },
  });
  await applyCrmLeadScope(client.from('leads').select('*', { count: 'exact' }).range(0, 9), employee);
  await applyCrmLeadScope(client.from('leads').update({ temperature: 'hot' }).eq('id', randomUUID()), employee).select();
  const activityQuery = client.from('lead_activities').select('*, leads!inner(name, assigned_to)');
  await applyCrmLeadScope(activityQuery, employee, 'leads');
  await applyCrmLeadScope(client.from('leads').select('*'), admin);
  for (const url of requests.slice(0, 2)) {
    assert.equal(url.searchParams.get('assigned_to'), `eq.${employee.userId}`);
    assert.equal(url.searchParams.get('or'), '(temperature.is.null,temperature.neq.bogus)');
  }
  assert.equal(requests[2].searchParams.get('leads.assigned_to'), `eq.${employee.userId}`);
  assert.equal(requests[2].searchParams.get('leads.or'), '(temperature.is.null,temperature.neq.bogus)');
  assert.equal(requests[3].searchParams.has('or'), false, 'Admins can query Bogus leads');
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create table admin_users(user_id uuid primary key, role text, active boolean);
      create table leads(
        id uuid primary key default gen_random_uuid(), name text default 'Synthetic customer', email text,
        assigned_to text, status text default 'new', created_at timestamptz default now(), updated_at timestamptz default now(),
        next_follow_up_at timestamptz, last_activity_at timestamptz, first_contacted_at timestamptz,
        last_contacted_at timestamptz, read boolean default false,
        last_modified_by text, last_modified_name text, last_modified_email text
      );
      create table lead_activities(
        id uuid primary key default gen_random_uuid(), lead_id uuid references leads(id), activity_type text,
        body text, outcome text, actor_id text, actor_name text, actor_email text, metadata jsonb default '{}', created_at timestamptz default now()
      );
      create table crm_communications(
        id uuid primary key, lead_id uuid references leads(id), actor_id text, actor_name text, actor_email text,
        recipient text, subject text, body text, status text default 'pending', activity_id uuid references lead_activities(id),
        created_at timestamptz default now(), finished_at timestamptz
      );
    `);
    const security = readFileSync('supabase/migrations/20260906_crm_security_communications.sql', 'utf8');
    for (const name of ['crm_assert_actor_access', 'crm_touch_lead_from_activity']) {
      const definition = security.match(new RegExp(`create or replace function public\\.${name}\\b[\\s\\S]*?\\$\\$;`, 'i'))?.[0];
      assert.ok(definition); await db.exec(definition);
    }
    await db.exec('create trigger touch_lead after insert on lead_activities for each row execute function crm_touch_lead_from_activity();');
    for (const file of ['20260930_crm_phone_calls.sql', '20261117_crm_ad_alerts.sql', '20261201_crm_mobile_push.sql', '20261207_crm_followup_productivity.sql']) {
      await db.exec(readFileSync(`supabase/migrations/${file}`, 'utf8'));
    }
    await db.query("insert into admin_users values($1,'employee',true),($2,'admin',true)", [employee.userId, admin.userId]);
    const id = randomUUID();
    await db.query("insert into leads(id,email,assigned_to,status,next_follow_up_at) values($1,'synthetic@example.invalid',$2,'qualified',now()-interval '1 minute')", [id, employee.userId]);
    const migration = readFileSync('supabase/migrations/20261222_crm_lead_temperature.sql', 'utf8');
    await db.exec(migration); await db.exec(migration);
    assert.equal((await db.query<{ temperature: null }>('select temperature from leads where id=$1', [id])).rows[0].temperature, null, 'Existing leads stay unclassified');
    await assert.rejects(db.query("update leads set temperature='invalid' where id=$1", [id]));

    const activity = (actor: string, owner: boolean) => db.query(
      "select crm_record_activity($1,$2,'Test actor','actor@example.invalid',$3,'call','Test contact','Completed','{\"source\":\"employee_report\",\"contactConfirmed\":true}')",
      [id, actor, owner],
    );
    const email = (actor: string, owner: boolean) => db.query(
      "select crm_reserve_email($1,$2,$3,'Test actor','actor@example.invalid',$4,'synthetic@example.invalid','Synthetic subject','Synthetic body')",
      [randomUUID(), id, actor, owner],
    );
    const whatsapp = (actor: string, owner: boolean) => db.query(
      "select crm_reserve_whatsapp($1,$2,$3,$4,'919876543210','Synthetic message')", [randomUUID(), id, actor, owner],
    );
    const call = (actor: string) => db.query(
      "insert into crm_call_requests(id,lead_id,actor_id,agent_phone,customer_phone,caller_id) values($1,$2,$3,'919999999991','919999999992','919999999993')",
      [randomUUID(), id, actor],
    );
    await db.query("update leads set temperature='hot',last_modified_by=$2,last_modified_name='Employee' where id=$1", [id, employee.userId]);
    await activity(employee.userId, false); await email(employee.userId, false); await whatsapp(employee.userId, false); await call(employee.userId);
    const before = (await db.query('select assigned_to,status,next_follow_up_at,first_contacted_at,last_contacted_at from leads where id=$1', [id])).rows[0];
    await db.query("update leads set temperature='bogus',last_modified_by=$2,last_modified_name='Employee' where id=$1", [id, employee.userId]);
    const after = (await db.query('select assigned_to,status,next_follow_up_at,first_contacted_at,last_contacted_at from leads where id=$1', [id])).rows[0];
    assert.deepEqual(after, before, 'Marking Bogus preserves the lead and its previous sales progress');

    for (const action of [activity, email, whatsapp]) {
      await assert.rejects(action(employee.userId, false), (error: unknown) => (error as { code: string }).code === '42501');
      await assert.rejects(action(employee.userId, true), 'A staff actor cannot claim owner access');
      await action(admin.userId, true);
    }
    await assert.rejects(call(employee.userId)); await call(admin.userId); await call('env-admin:developer');
    assert.equal((await db.query<{ n: number }>('select enqueue_crm_followups() n')).rows[0].n, 0, 'Bogus leads do not schedule reminders');
    const progress = (await db.query<{ v: { assignedTotal: number; lastContact: unknown } }>('select crm_employee_progress($1,false) v', [employee.userId])).rows[0].v;
    assert.equal(progress.assignedTotal, 0); assert.equal(progress.lastContact, null, 'Progress must not expose a Bogus lead name');

    // Admin recovery restores access without changing assignment or sales stage.
    await db.query("update leads set temperature='hot',last_modified_by=$2,last_modified_name='Admin' where id=$1", [id, admin.userId]);
    await activity(employee.userId, false); await email(employee.userId, false); await whatsapp(employee.userId, false); await call(employee.userId);
    assert.equal((await db.query<{ n: number }>('select enqueue_crm_followups() n')).rows[0].n, 1);
    const history = (await db.query<{ metadata: { temperature: { from: string | null; to: string } }; actor_id: string }>("select metadata,actor_id from lead_activities where activity_type='temperature_change' order by created_at,id")).rows;
    assert.deepEqual(history.map(row => row.metadata.temperature), [{ from: null, to: 'hot' }, { from: 'hot', to: 'bogus' }, { from: 'bogus', to: 'hot' }]);
    assert.equal(history[2].actor_id, admin.userId);
    await db.query("update leads set temperature='hot' where id=$1", [id]);
    assert.equal((await db.query<{ n: number }>("select count(*)::int n from lead_activities where activity_type='temperature_change'")).rows[0].n, 3, 'Unchanged categories do not add duplicate history');
    for (const signature of ['crm_record_activity(uuid,text,text,text,boolean,text,text,text,jsonb)', 'crm_reserve_email(uuid,uuid,text,text,text,boolean,text,text,text)', 'crm_reserve_whatsapp(uuid,uuid,text,boolean,text,text)', 'crm_employee_progress(text,boolean)']) {
      assert.equal((await db.query<{ allowed: boolean }>("select has_function_privilege('anon',$1,'execute') allowed", [signature])).rows[0].allowed, false);
    }
    console.log('Lead categories passed: migration/rerun, call ordering, staff restrictions, locked communication checks, reminders, private progress, audit history and admin recovery.');
  } finally { await db.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
