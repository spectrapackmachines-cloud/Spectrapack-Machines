const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const { PGlite } = require('@electric-sql/pglite');

async function main() {
  const load = Module._load;
  const extension = Module._extensions['.ts'];
  const leads = [
    { id: 'meta', source: 'meta-lead-ad' },
    { id: 'manual', source: 'contact', origin: 'manual' },
    { id: 'upload', source: 'staff-import', origin: 'import', created_by: 'staff' },
    { id: 'meta-website', source: 'contact', utm_source: 'facebook', utm_medium: 'paid_social' },
    { id: 'google', source: 'google-ads-lead-form' },
    { id: 'direct', source: 'contact' },
  ];
  const jobs = leads.map(lead => ({ lead_id: lead.id, claim_token: `claim-${lead.id}`, attempts: 1 }));
  const updates = [], sent = [], pushes = [];
  const db = {
    rpc: () => ({ abortSignal: async () => ({ data: jobs.length ? [jobs.shift()] : [], error: null }) }),
    from: table => table === 'leads'
      ? { select: () => ({ eq: (_, id) => ({ single: async () => ({ data: leads.find(lead => lead.id === id) }) }) }) }
      : { update: values => {
        const filters = {};
        const query = {
          eq: (key, value) => { filters[key] = value; return query; },
          then: resolve => { updates.push({ values, filters }); return Promise.resolve({ error: null }).then(resolve); },
        };
        return query;
      } },
  };
  Module._extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
  Module._load = function (request, parent, isMain) {
    if (parent?.filename.endsWith('lead-notifications.ts')) {
      if (request === 'server-only') return {};
      if (request === './supabase') return { getSupabaseAdmin: () => db };
      if (request === './email') return { isEmailConfigured: () => true };
      if (request === './notifications') return { sendLeadOwnerNotificationEmail: async input => { sent.push(input.leadId); return { sent: true }; } };
      if (request === './crm-push') return { dispatchCrmPush: async id => { pushes.push(id); return { sent: 6 }; } };
    }
    return load.call(this, request, parent, isMain);
  };
  try {
    const { dispatchLeadNotifications } = require('../src/lib/lead-notifications.ts');
    const result = await dispatchLeadNotifications();
    assert.equal(result.sent, 2); assert.equal(result.failed, 0);
    assert.deepEqual(sent, ['google', 'direct']);
    assert.equal(pushes.length, 1, 'CRM push still runs before email filtering');
    for (const update of updates.slice(0, 4)) {
      assert.equal(update.values.status, 'pending');
      assert.equal(update.values.locked_until, 'infinity');
      assert.equal(update.values.claim_token, null);
      assert.equal(update.filters.status, 'processing');
      assert.ok(update.filters.claim_token, 'Suppression must acknowledge only its own claim');
    }
    assert.ok(updates.slice(4).every(update => update.values.status === 'sent'));
  } finally {
    Module._load = load;
    if (extension) Module._extensions['.ts'] = extension; else delete Module._extensions['.ts'];
  }

  const sql = new PGlite();
  try {
    await sql.exec('create role anon; create role authenticated; create role service_role; create table leads(id uuid primary key default gen_random_uuid());');
    await sql.exec(fs.readFileSync('supabase/migrations/20261125_crm_lead_email_notifications.sql', 'utf8'));
    const lead = (await sql.query('insert into leads default values returning id')).rows[0];
    assert.equal((await sql.query('select * from claim_crm_lead_notifications()')).rows.length, 1);
    await sql.query("update crm_lead_email_notifications set status='pending',locked_until='infinity',claim_token=null where lead_id=$1", [lead.id]);
    assert.equal((await sql.query('select * from claim_crm_lead_notifications()')).rows.length, 0, 'Cancelled alert is never claimed again');
    assert.equal((await sql.query('select * from claim_crm_lead_notifications($1,1)', [lead.id])).rows.length, 0);
    assert.equal((await sql.query('select count(*)::int as total from leads')).rows[0].total, 1, 'CRM lead remains stored');
  } finally { await sql.close(); }
  console.log('Queue suppression, Google/direct delivery, CRM push and PostgreSQL retry cancellation passed; no emails sent.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
