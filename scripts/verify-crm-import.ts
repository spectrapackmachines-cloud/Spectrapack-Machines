import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { importCellText, importContactKeys, suggestImportField } from '../src/lib/crm-import';

async function main() {
  const db = new PGlite();
  const anjali = 'f6bf6a02-383a-4861-b8e4-4b0489ac1482';
  const sonali = '4c454907-a222-4db9-9b41-e93b65cbb214';
  const owner = 'cb10022d-c645-4ed3-acc0-b8a4895a1293';
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create table public.admin_users(user_id uuid primary key, display_name text, email text, role text, active boolean);
      create table public.leads(id uuid primary key default gen_random_uuid(), name text, phone text, email text,
        company text, machine_interest text, message text, source text, origin text, assigned_to text,
        created_by text, created_by_name text, created_by_email text, last_modified_by text,
        last_modified_name text, last_modified_email text, read boolean, status text, priority text);`);
    const access = readFileSync('supabase/migrations/20260906_crm_security_communications.sql', 'utf8')
      .match(/create or replace function public\.crm_assert_actor_access[\s\S]*?\$\$;/)?.[0];
    assert.ok(access);
    await db.exec(access);
    const migration = readFileSync('supabase/migrations/20261203_crm_contact_import.sql', 'utf8');
    await db.exec(migration); await db.exec(migration);
    for (const [id, name, role] of [[anjali, 'Anjali', 'staff'], [sonali, 'Sonali', 'staff'], [owner, 'Owner', 'owner']]) {
      await db.query('insert into admin_users values($1,$2,$3,$4,true)', [id, name, `${name}@example.test`, role]);
    }
    const run = async (rows: object[], actor = anjali, assignee = actor, privileged = false) => {
      const { rows: result } = await db.query<{ result: { imported: number; assigned: number; skipped: number; details: Record<string, unknown>[] } }>(
        'select public.crm_import_leads($1::jsonb,$2,$3,$4,$5,$6) as result',
        [JSON.stringify(rows), actor, 'Uploader', 'uploader@example.test', privileged, assignee]);
      return result[0].result;
    };
    const row = { name: 'Uploaded customer', phone: '9876543210', email: 'customer@example.test', message: 'Original uploaded notes' };
    const first = await run([row, { ...row, name: 'Repeated row', phone: '+91 98765 43210' }]);
    assert.equal(first.imported, 1); assert.equal(first.skipped, 1);
    assert.equal(first.details[1].assigneeName, 'Anjali');
    const duplicate = await run([{ ...row, email: 'CUSTOMER@EXAMPLE.TEST' }], sonali);
    assert.equal(duplicate.imported, 0); assert.equal(duplicate.details[0].status, 'already_assigned');
    assert.equal(duplicate.details[0].assigneeName, 'Anjali'); assert.equal(duplicate.details[0].leadId, null);
    assert.equal(duplicate.details[0].name, row.name, 'Only uploaded customer data is returned');
    await db.query("insert into leads(name,phone,email,message,status) values('Existing customer','919876543211','unassigned@example.test','Existing notes','qualified')");
    const claim = await run([{ ...row, phone: '09876543211', email: 'unassigned@example.test' }], sonali);
    assert.equal(claim.assigned, 1); assert.equal(claim.imported, 0);
    const saved = (await db.query<{ message: string; status: string; assigned_to: string }>("select * from leads where email='unassigned@example.test'")).rows[0];
    assert.equal(saved.message, 'Existing notes'); assert.equal(saved.status, 'qualified'); assert.equal(saved.assigned_to, sonali);
    const conflict = await run([{ ...row, email: 'unassigned@example.test' }]);
    assert.equal(conflict.details[0].status, 'conflict'); assert.equal(conflict.imported, 0);
    assert.ok(String(conflict.details[0].assigneeName).includes('Sonali'));
    await assert.rejects(run([row], sonali, anjali), /Only the owner/);
    await assert.rejects(run([row], sonali, anjali, true), /CRM access denied/);
    const ownerImport = await run([{ name: 'New owner upload', phone: '9876543212' }], owner, sonali, true);
    assert.equal(ownerImport.imported, 1); assert.equal(ownerImport.details[0].assigneeName, 'Sonali');
    const shared = { name: 'Shared review contact', phone: '9876543219' };
    assert.equal((await run([shared], owner, null as unknown as string, true)).imported, 1);
    assert.equal((await run([shared], owner, null as unknown as string, true)).details[0].status, 'unassigned');
    assert.equal((await db.query<{ assigned_to: string | null }>("select assigned_to from leads where name='Shared review contact'")).rows[0].assigned_to, null);
    await assert.rejects(run([shared], sonali, null as unknown as string), /Only the owner/);
    const aliased = await run([{ name: 'Alias customer', phone: '9876543213', contact_keys: ['phone:919876543214', 'email:alternate@example.test'] }]);
    assert.equal(aliased.imported, 1);
    assert.equal((await run([{ name: 'Alternate phone', phone: '+91 9876543214' }], sonali)).skipped, 1);
    assert.equal((await run([{ name: 'Alternate email', email: 'alternate@example.test' }], sonali)).skipped, 1);
    const before = (await db.query('select * from leads')).rows.length;
    await assert.rejects(run([{ name: 'Must roll back', phone: '9876543215' }, { name: '', phone: '' }]), /required/);
    assert.equal((await db.query('select * from leads')).rows.length, before, 'Whole batch rolls back on invalid input');
    await assert.rejects(run([]), /between 1 and 200/);
    await db.query('update admin_users set active=false where user_id=$1', [anjali]);
    await assert.rejects(run([row]), /CRM access denied/);
    await assert.rejects(run([row], owner, anjali, true), /active team member/);
    for (const phone of ['9876543210', '+91 98765 43210', '09876543210', '00919876543210', '+14155552671']) {
      const sql = (await db.query<{ key: string }>('select public.crm_import_phone_key($1) as key', [phone])).rows[0].key;
      assert.deepEqual(importContactKeys({ phone }), [`phone:${sql}`]);
    }
    assert.equal(suggestImportField('Contact No'), 'phone');
    assert.equal(importCellText({ text: { richText: [{ text: 'customer' }, { text: '@example.test' }] }, hyperlink: 'mailto:customer@example.test' }), 'customer@example.test');
    await db.exec('set role authenticated;');
    await assert.rejects(db.query('select public.crm_import_leads($1,$2,$3,$4,$5,$6)', ['[]', sonali, '', '', false, sonali]), /permission denied/);
    console.log('CRM import checks passed: global deduplication, normalized contacts, ownership preservation, claiming, aliases, conflicts, permissions, atomic rollback and repeatable migration.');
  } finally { await db.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
