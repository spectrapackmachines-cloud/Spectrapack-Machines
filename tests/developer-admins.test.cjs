const test = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const source = fs.readFileSync('src/app/api/admin/developer/admins/route.ts', 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

function setup() {
  const state = { writes: [], accounts: [], trusted: true };
  const db = {
    insert: async row => { state.writes.push(row); return { error: state.failure }; },
    delete() { state.filters = {}; return this; },
    eq(k,v) { state.filters[k] = v; return this; },
    select() { return this; },
    single: async () => ({ data: state.filters }),
  };
  const imports = {
    'next/server': { NextResponse: { json: v => v } },
    'developer-staff-access': { getDeveloperStaffContext: () => state.blocked ? { response: 403 } : { viewer: { userId: 'owner' } } },
    crm: { listCrmTeam: () => state.accounts, CrmValidationError: Error },
    'crm-http': { isTrustedCrmMutation: () => state.trusted, crmOriginResponse: () => 403, readCrmInput: req => req.input, crmErrorResponse: () => 400 },
    'crm-policy': { isCrmUuid: () => true },
    'rate-limit': { enforceMappedRateLimit: () => ({}) },
    'admin-identity': { getConfiguredEnvAdmin: () => ({email:'owner@example.com'}) },
    supabase: { getSupabaseAdmin: () => ({ from: () => db }) },
    'database-auth': { createAccount: () => ({data:{user:{id:'new'}}}), deleteAccount: id => { state.rollback = id; } },
    postgres: { usesPostgres: () => true, getPostgresPool: () => ({query: (_,ids) => {state.retired = ids;}}) },
  };
  const routes = {};
  new Function('require','exports',code)(name => imports[name.replace('@/lib/','')],routes);
  state.call = (method,input) => routes[method]({method,input});
  return state;
}

const input = { name:'Test', email:'test@example.com', password:'fixture-password', role:'owner' };
test('developer guard and origin check run before writes',async () => {
  const s=setup();
  s.blocked=true;
  for (const method of ['GET','POST','DELETE']) assert.equal(await s.call(method,input),403);
  s.blocked=false;
  s.trusted=false;
  assert.equal(await s.call('POST',input),403);
  assert.equal(s.writes.length,0);
});
test('admin role is fixed, password is never returned, failed registration cleans up',async () => {
  const s=setup();
  assert.equal(await s.call('POST',{...input,password:'weak'}),400);
  assert.equal(await s.call('POST',{...input,email:'owner@example.com'}),400);
  assert.deepEqual(await s.call('POST',input),{ok:true});
  assert.deepEqual(s.writes,[{user_id:'new',email:input.email,display_name:'Test',role:'admin',active:true}]);
  s.failure=true;
  assert.equal(await s.call('POST',input),400);
  assert.equal(s.rollback,'new');
});
test('deletion requires a matching admin identity and checks role at write time',async () => {
  const s=setup();
  const target={userId:'other',email:input.email};
  for (const role of ['owner','staff','superadmin']) {
    s.accounts=[{...target,role}];
    assert.equal(await s.call('DELETE',target),400);
  }
  s.accounts=[{...target,role:'admin'}];
  assert.equal(await s.call('DELETE',{...target,email:'wrong@example.com'}),400);
  assert.equal(s.filters,undefined);
  assert.deepEqual(await s.call('DELETE',target),{ok:true});
  assert.deepEqual(s.filters,{user_id:'other',role:'admin',email:input.email});
  assert.deepEqual(s.retired,['other']);
});
