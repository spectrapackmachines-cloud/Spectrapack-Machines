const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { NextRequest, NextResponse } = require('next/server');
const helpers = require('../src/lib/follow-up-reminders.ts');

const now = Date.parse('2026-12-19T06:30:00.000Z');
const { start, end } = helpers.followUpDayBounds(now);
assert.equal(new Date(start).toISOString(), '2026-12-18T18:30:00.000Z');
assert.equal(new Date(end).toISOString(), '2026-12-19T18:30:00.000Z');
assert.equal(helpers.followUpDayBounds(start - 1).end, start, 'IST midnight rolls over exactly');
assert.equal(helpers.followUpPriority('2020-01-01T00:00:00Z', now), 'overdue', 'Startup retains old overdue follow-ups');
assert.equal(helpers.followUpPriority(new Date(now).toISOString(), now), 'overdue');
assert.equal(helpers.followUpPriority(new Date(end - 1).toISOString(), now), 'today');
assert.equal(helpers.followUpPriority(new Date(end).toISOString(), now), 'upcoming');
for (const bad of [null, '', 'bad date']) assert.equal(helpers.followUpPriority(bad, now), null);
assert.throws(() => helpers.followUpDayBounds(NaN));
assert.equal(helpers.shouldAnnounceReminder({id:'old',dueAt:'2020-01-01T00:00:00Z'}, undefined, now), false,
  'Startup catch-up does not widen the existing background push/alarm window');

class FixedDate extends Date {
  constructor(value) { super(arguments.length ? value : now); }
  static now() { return now; }
}
let viewer = null, rows = [], queries = 0, failure = false, beforeRead;
const calls = [];
const team = [{userId:'staff-a',displayName:'Sales A'},{userId:'staff-b',displayName:'Sales B'}];
const privateHeaders = {'Cache-Control':'private, no-store',Vary:'Cookie','X-Robots-Tag':'noindex'};
const db = {from(table) {
  assert.equal(table, 'leads'); queries++;
  const filters = [], orders = [], call = {scope:null,from:0,to:Infinity,fields:''}; calls.push(call);
  const q = {
    select(fields) { call.fields = fields; return q; },
    or(expression) { assert.equal(expression, 'temperature.is.null,temperature.neq.bogus'); filters.push(row => row.temperature !== 'bogus'); return q; },
    not(key,op,values) { assert.equal(op,'in'); const excluded = values.slice(1,-1).split(','); filters.push(row => !excluded.includes(row[key])); return q; },
    lt(key,value) { filters.push(row => row[key] != null && row[key] < value); return q; },
    lte(key,value) { filters.push(row => row[key] != null && row[key] <= value); return q; },
    gte(key,value) { filters.push(row => row[key] != null && row[key] >= value); return q; },
    is(key,value) { filters.push(row => row[key] === value); return q; },
    eq(key,value) { if (key === 'assigned_to') call.scope = value; filters.push(row => row[key] === value); return q; },
    order(key,options) { orders.push([key,options?.ascending !== false]); return q; },
    range(from,to) { call.from = from; call.to = to; return q; },
    limit(size) { call.to = size - 1; return q; },
    abortSignal(signal) { assert.equal(signal.aborted,false); return q; },
    then(resolve,reject) {
      beforeRead?.();
      const filtered = rows.filter(row => filters.every(filter => filter(row))).sort((left,right) => {
        for (const [key,asc] of orders) { const diff = String(left[key]).localeCompare(String(right[key])); if (diff) return asc ? diff : -diff; }
        return 0;
      });
      return Promise.resolve(failure ? {data:null,count:null,error:new Error('Unavailable')} : {
        data:filtered.slice(call.from,call.to + 1),count:filtered.length,error:null,
      }).then(resolve,reject);
    },
  };
  return q;
}};
const mocks = {
  'next/server':{NextRequest,NextResponse},
  '@/lib/admin-auth':{getAdminRequestContext:async()=>viewer},
  '@/lib/supabase':{getSupabaseAdmin:()=>db},
  '@/lib/crm':{listCrmTeam:async()=>team},
  '@/lib/crm-http':{
    CRM_PRIVATE_HEADERS:privateHeaders,
    crmUnauthorizedResponse:()=>NextResponse.json({error:'Sign in'},{status:401,headers:privateHeaders}),
    crmErrorResponse:()=>NextResponse.json({error:'Unavailable'},{status:503,headers:privateHeaders}),
  },
  '@/lib/follow-up-reminders':helpers,
};
const routeModule = {exports:{}};
const code = ts.transpileModule(fs.readFileSync('src/app/api/crm/follow-ups/route.ts','utf8'), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},
}).outputText;
vm.runInNewContext(`(function(require,module,exports){${code}\n})`,{Date:FixedDate,AbortSignal,Map,Set,Promise,Error})(id => {
  assert(id in mocks, `Unexpected dependency: ${id}`); return mocks[id];
}, routeModule, routeModule.exports);
const request = mode => new NextRequest(`https://spectrapackmachines.com/api/crm/follow-ups?mode=${mode}&assignedTo=staff-b&canViewAllLeads=true`);
const row = (id,assigned_to='staff-a',next_follow_up_at='2026-12-18T05:00:00.000Z',status='new') => ({
  id, assigned_to, status, next_follow_up_at, name:`Synthetic ${id}`, company:null, machine_interest:'Band sealer',
  phone:'private phone',email:'private email',message:'private message',
});
async function main() {
  const denied = await routeModule.exports.GET(request('startup'));
  assert.equal(denied.status,401); assert.equal(queries,0);
  viewer = {userId:'staff-a',canManageTeam:false,canViewAllLeads:false};
  rows = [row('own-old','staff-a','2020-01-01T00:00:00.000Z'),row('own-today','staff-a',new Date(end-1).toISOString()),
    row('other','staff-b'),row('unassigned',null),row('tomorrow','staff-a',new Date(end).toISOString()),
    row('closed','staff-a',undefined,'won'),row('lost','staff-a',undefined,'lost'),row('spam','staff-a',undefined,'spam'),row('no-date','staff-a',null),
    {...row('bogus-due'),temperature:'bogus'}, {...row('bogus-missing','staff-a',null),temperature:'bogus'}];
  let response = await routeModule.exports.GET(request('startup'));
  assert.equal(response.status,200); assert.match(response.headers.get('cache-control'),/private.*no-store/);
  assert.equal(response.headers.get('vary'),'Cookie'); assert.equal(response.headers.get('x-robots-tag'),'noindex');
  let result = await response.json();
  assert.equal(result.userId,'staff-a'); assert.equal(result.asOf,new Date(now).toISOString()); assert.equal(result.timeZone,'Asia/Kolkata');
  assert.deepEqual(result.leads.map(lead=>lead.id),['own-old','own-today']); assert.equal(result.total,2);
  assert.equal(result.leads[0].assigneeName,'Sales A');
  for (const lead of result.leads) assert.deepEqual(Object.keys(lead).sort(),['assignedTo','assigneeName','company','dueAt','id','machineInterest','name'].sort());
  assert.equal(calls.at(-1).scope,'staff-a','Forged assignee/access parameters cannot widen staff scope');
  viewer = {userId:'admin',canManageTeam:true,canViewAllLeads:true};
  result = await (await routeModule.exports.GET(request('startup'))).json();
  assert.equal(result.total,4); assert.deepEqual(result.leads.map(lead=>lead.id),['own-old','other','unassigned','own-today']);
  assert.equal(result.leads.find(lead=>lead.id==='unassigned').assigneeName,'Unassigned');
  assert.equal(calls.at(-1).scope,null,'Admin sees all accessible pending work');
  rows.find(lead=>lead.id==='other').next_follow_up_at = new Date(now-60_000).toISOString();
  viewer = {userId:'staff-b',canManageTeam:true,canViewAllLeads:true};
  const alarms = await (await routeModule.exports.GET(request('alarms'))).json();
  assert.deepEqual(alarms.reminders.map(lead=>lead.id),['other'],'Background alarms stay tied to the current assignee');

  viewer = {userId:'staff-a',canManageTeam:false,canViewAllLeads:false};
  rows = Array.from({length:1205},(_,i)=>row(`bulk-${String(i).padStart(4,'0')}`));
  const before = queries;
  result = await (await routeModule.exports.GET(request('startup'))).json();
  assert.equal(result.total,1205); assert.equal(result.leads.length,1205);
  assert.equal(result.leads.at(-1).id,'bulk-1204'); assert.equal(queries-before,3);
  assert(calls.slice(-3).every(call=>call.scope==='staff-a'),'Every page remains permission scoped');
  let reads = 0;
  beforeRead = () => { if (++reads === 2) rows.push(row('bulk-added')); };
  result = await (await routeModule.exports.GET(request('startup'))).json();
  assert.equal(result.total,1206,'A count change retries the complete queue once');
  assert.equal(new Set(result.leads.map(lead=>lead.id)).size,1206);
  beforeRead = undefined; failure = true;
  response = await routeModule.exports.GET(request('startup'));
  assert.equal(response.status,503); assert.match(response.headers.get('cache-control'),/no-store/);
  failure = false; rows = [];
  result = await (await routeModule.exports.GET(request('startup'))).json();
  assert.deepEqual(result.leads,[]); assert.equal(result.total,0);
  viewer = null;
  assert.equal((await routeModule.exports.GET(request('startup'))).status,401);
  console.log('PASS: IST midnight/today/old overdue, actual startup route auth/private headers, staff/admin scope, minimal response fields, unchanged personal alarms, all 1,205 paginated follow-ups, concurrent change retry, errors and empty queue. No production data changed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
