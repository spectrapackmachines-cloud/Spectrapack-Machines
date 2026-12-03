const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const next = require('next/server');

require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, file);
const types = require('../src/lib/crm-types.ts');
const policy = require('../src/lib/crm-policy.ts');
const passwordPolicy = require('../src/lib/staff-password-policy.ts');
const { isStaffFedLead, isNewIncomingLead } = require('../src/lib/crm-lead-origin.ts');
const { buildCrmInsights } = require('../src/lib/crm-presentation.ts');

function loadModule(file, dependencies, source = fs.readFileSync(file, 'utf8')) {
  const module = { exports: {} };
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, console, Headers, TextDecoder, AbortSignal,
    require(name) { if (name === 'server-only') return {}; if (name in dependencies) return dependencies[name]; throw new Error(`Unexpected test dependency: ${name}`); },
  }, { filename: file });
  return module.exports;
}

async function main() {
  const base = { name: 'Example', source: 'contact', origin: 'website', createdBy: '', status: 'new', message: '', machineInterest: '', createdAt: '2026-12-03T04:00:00Z' };
  const manual = { ...base, origin: 'manual', source: 'staff-phone', createdBy: 'staff' };
  const imported = { ...base, origin: 'import', source: 'staff-other', createdBy: 'owner' };
  const adImport = { ...base, origin: 'import', source: 'meta-lead-ad' };
  const reassigned = { ...base, assignedTo: 'staff' };
  for (const lead of [manual, imported, { ...base, source: 'staff-referral' }, { ...base, origin: 'import', createdBy: 'staff' }]) {
    assert.equal(isStaffFedLead(lead), true); assert.equal(isNewIncomingLead(lead), false);
  }
  for (const lead of [base, adImport, reassigned, { ...base, source: 'google-ads-lead-form' }]) {
    assert.equal(isStaffFedLead(lead), false); assert.equal(isNewIncomingLead(lead), true);
  }
  assert.equal(isNewIncomingLead({ ...base, status: 'won' }), false);
  const insights = buildCrmInsights([manual, imported, adImport, reassigned]);
  assert.equal(insights.staffFed, 2); assert.equal(insights.total, 4);

  const owner = { userId: 'cb10022d-c645-4ed3-acc0-b8a4895a1293', displayName: 'Developer', email: 'developer@example.test', role: 'owner', canManageTeam: true, canViewAllLeads: true };
  const employeeId = 'f6bf6a02-383a-4861-b8e4-4b0489ac1482';
  const adminId = 'c9a67ecd-577a-410a-815f-c72310624aa2';
  const team = [
    { ...owner, active: true },
    { userId: employeeId, displayName: 'Employee', email: 'employee@example.test', role: 'staff', active: true },
    { userId: adminId, displayName: 'Admin', email: 'admin@example.test', role: 'admin', active: true },
  ];
  const authWrites = [], accountWrites = [];
  let authFailure = false;
  const client = { auth: { admin: { async updateUserById(id, value) { authWrites.push({ id, value }); return { error: authFailure ? { message: 'Provider unavailable' } : null }; } } },
    from() { return { update(value) { return { async eq(_, id) { accountWrites.push({ id, value }); return { error: null }; } }; },
      select() { return { eq(_, id) { return { async single() { const m = team.find(member => member.userId === id); return { data: { user_id: m.userId, display_name: m.displayName, email: m.email, role: m.role, active: m.active }, error: null }; } }; } }; } }; },
  };
  // Execute the actual service declarations with an in-memory auth provider.
  const crmFile = path.resolve('src/lib/crm.ts');
  const ast = ts.createSourceFile(crmFile, fs.readFileSync(crmFile, 'utf8'), ts.ScriptTarget.Latest, true);
  const names = new Set(['CrmValidationError', 'CrmAccessError', 'toText', 'mapTeamRow', 'countActiveStaff', 'updateCrmTeamMember']);
  const declarations = ast.statements.filter(node => names.has(node.name?.text) || node.declarationList?.declarations.some(declaration => names.has(declaration.name?.text))).map(node => node.getText(ast)).join('\n');
  const service = loadModule(crmFile, { serviceDependencies: { ...passwordPolicy, isCrmOwnerRole: types.isCrmOwnerRole,
    getSupabaseAdmin: () => client, listCrmTeam: async () => team, throwDatabaseError: error => { throw error; } } }, `
    const { isCrmOwnerRole, canChangeStaffPassword, staffPasswordError, getSupabaseAdmin, listCrmTeam, throwDatabaseError } = require('deps');
    const MAX_ACTIVE_STAFF = 10;
    ${declarations}
  `.replace("require('deps')", "require('serviceDependencies')"));

  let viewerState = owner, allowed = true, pinUnlocked = true, pinAvailable = true;
  const http = loadModule(path.resolve('src/lib/crm-http.ts'), { 'next/server': next,
    './crm': { ...service, CrmSchemaError: class extends Error {} }, './crm-policy': policy });
  const guard = loadModule(path.resolve('src/lib/developer-staff-access.ts'), { 'next/server': next,
    './admin-auth': { getAdminRequestContext: async () => viewerState },
    './developer-access': { getDeveloperAccess: async () => ({ allowed }) },
    './developer-pin': { getDeveloperPinState: async () => ({ available: pinAvailable, configured: true }), isDeveloperPinUnlocked: async () => pinUnlocked },
    './crm-http': http,
  });
  const dependencies = { 'next/server': next, '@/lib/developer-staff-access': guard,
    '@/lib/crm': { ...service, listCrmTeam: async () => team }, '@/lib/staff-password-policy': passwordPolicy,
    '@/lib/crm-http': http, '@/lib/rate-limit': { enforceMappedRateLimit: async () => ({ headers: {}, limitedResponse: null }) },
    '@/lib/admin-auth': { getAdminRequestContext: async () => viewerState },
  };
  const route = loadModule(path.resolve('src/app/api/admin/developer/staff/route.ts'), dependencies);
  const legacy = loadModule(path.resolve('src/app/api/crm/team/[id]/route.ts'), dependencies);
  const testPassword = 'Synthetic-test-password-123';
  const request = (body, origin = 'https://crm.example.test', method = 'POST') => new next.NextRequest('https://crm.example.test/api/admin/developer/staff', {
    method, headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const reset = () => { viewerState = owner; allowed = true; pinUnlocked = true; pinAvailable = true; };
  const change = body => route.POST(request(body || { userId: employeeId, password: testPassword }));
  viewerState = null;
  assert.equal((await route.GET(request({}, undefined, 'POST'))).status, 401);
  assert.equal((await change()).status, 401);
  reset(); allowed = false;
  assert.equal((await change()).status, 403);
  assert.equal((await route.GET(request({}))).status, 403);
  reset(); viewerState = { ...owner, role: 'staff', canManageTeam: false };
  assert.equal((await change()).status, 403);
  reset(); pinUnlocked = false;
  assert.equal((await change()).status, 423);
  assert.equal((await route.GET(request({}))).status, 423);
  reset(); pinAvailable = false;
  assert.equal((await change()).status, 423);
  reset();
  assert.equal((await route.POST(request({ userId: employeeId, password: testPassword }, 'https://attacker.example'))).status, 403);
  assert.equal((await change({ userId: employeeId, password: 'short' })).status, 400);
  assert.equal((await change({ userId: employeeId, password: ' '.repeat(10) })).status, 400);
  assert.equal((await change({ userId: employeeId, password: 'x'.repeat(129) })).status, 400);
  assert.equal((await change({ userId: 'not-an-id', password: testPassword })).status, 400);
  assert.equal((await change({ userId: owner.userId, password: testPassword })).status, 400);
  assert.equal((await change({ userId: adminId, password: testPassword })).status, 403);
  assert.equal(authWrites.length, 0, 'Denied/invalid requests must never reach the password provider');
  const staffList = await route.GET(request({}));
  assert.equal(staffList.status, 200);
  assert.deepEqual((await staffList.json()).staff.map(m => m.userId), [employeeId]);
  const changed = await change();
  assert.equal(changed.status, 200);
  const result = await changed.json();
  assert.match(result.notice, /Employee/);
  assert.ok(!JSON.stringify(result).includes(testPassword), 'Responses never echo passwords');
  assert.equal(authWrites.length, 1); assert.equal(authWrites[0].id, employeeId);
  assert.equal(authWrites[0].value.password, testPassword);
  assert.equal(accountWrites.length, 0, 'Password changes must not enable accounts or alter roles');
  team[1].active = false;
  assert.equal((await change()).status, 200); assert.equal(team[1].active, false);
  authFailure = true;
  assert.equal((await change()).status, 400, 'Provider rejection is surfaced as failure');
  authFailure = false;
  const beforeLegacy = authWrites.length;
  allowed = false;
  assert.equal((await legacy.PATCH(request({ password: testPassword }, undefined, 'PATCH'), { params: { id: employeeId } })).status, 403);
  reset(); pinUnlocked = false;
  assert.equal((await legacy.PATCH(request({ password: testPassword }, undefined, 'PATCH'), { params: { id: employeeId } })).status, 423);
  assert.equal(authWrites.length, beforeLegacy, 'The older team endpoint cannot bypass developer/PIN checks');
  assert.equal(passwordPolicy.canChangeStaffPassword({ userId: employeeId, role: 'owner' }, owner.userId), false);
  assert.equal(passwordPolicy.canChangeStaffPassword({ userId: employeeId, role: 'unknown' }, owner.userId), false);
  console.log('Staff controls passed: manual/import classification, automated ad imports, staff-only counts, developer/PIN/origin gates, protected accounts, password validation, masked responses, provider failures and legacy endpoint protection. All password writes used an in-memory fake.');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
