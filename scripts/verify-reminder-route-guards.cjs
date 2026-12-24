const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const {NextRequest,NextResponse}=require('next/server');
const {validateMachineDrawing,MACHINE_DRAWING_EXAMPLES}=require('../src/lib/machine-drawing.ts');
let viewer=null,queries=0,pdfCalls=0;
const rows=[{id:'bogus',assigned_to:'staff-a',temperature:'bogus',status:'new',name:'Synthetic bogus',next_follow_up_at:new Date(Date.now()-60000).toISOString()},{id:'own',assigned_to:'staff-a',status:'new',name:'Synthetic A',next_follow_up_at:new Date(Date.now()-60000).toISOString()},{id:'other',assigned_to:'staff-b',status:'new',name:'Synthetic B',next_follow_up_at:new Date(Date.now()-60000).toISOString()},{id:'closed',assigned_to:'staff-a',status:'won',name:'Synthetic closed',next_follow_up_at:new Date(Date.now()-60000).toISOString()}];
const db={from(table){queries++;let filtered=table==='admin_users'?[]:[...rows],cap=Infinity;const q={select(){return q;},or(expression){assert.equal(expression,'temperature.is.null,temperature.neq.bogus');filtered=filtered.filter(r=>r.temperature!=='bogus');return q;},eq(k,v){filtered=filtered.filter(r=>r[k==='leads.assigned_to'?'assigned_to':k]===v);return q;},not(k){filtered=filtered.filter(r=>!['won','lost','spam'].includes(r[k]));return q;},gte(k,v){filtered=filtered.filter(r=>r[k]>=v);return q;},lte(k,v){filtered=filtered.filter(r=>r[k]<=v);return q;},lt(k,v){filtered=filtered.filter(r=>r[k]<v);return q;},is(k,v){filtered=filtered.filter(r=>r[k==='leads.assigned_to'?'assigned_to':k]===v);return q;},order(){return q;},limit(n){cap=n;return q;},then(resolve,reject){return Promise.resolve({data:filtered.slice(0,cap),count:filtered.length,error:null}).then(resolve,reject);}};return q;}};
const privateHeaders={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex','Vary':'Cookie'};
const mocks={
 '@/lib/crm-policy':require('../src/lib/crm-policy.ts'),
 'node:crypto':require('node:crypto'),
 'next/server':{NextRequest,NextResponse},
 '@/lib/admin-auth':{getAdminRequestContext:async()=>viewer},
 '@/lib/supabase':{getSupabaseAdmin:()=>db},
 '@/lib/crm-http':{CRM_PRIVATE_HEADERS:privateHeaders,crmHeaders:extra=>({...privateHeaders,...extra}),crmUnauthorizedResponse:()=>NextResponse.json({error:'Unauthorized'},{status:401,headers:privateHeaders}),crmErrorResponse:()=>NextResponse.json({error:'Unavailable'},{status:503,headers:privateHeaders}),crmOriginResponse:()=>NextResponse.json({error:'Origin'},{status:403,headers:privateHeaders}),isTrustedCrmMutation:req=>req.headers.get('origin')==='https://spectrapackmachines.com',readCrmInput:req=>req.json()},
 '@/lib/machine-drawing':{validateMachineDrawing},
 '@/lib/machine-drawing-pdf':{createMachineDrawingPdf:async()=>{pdfCalls++;return new TextEncoder().encode('%PDF-1.7 synthetic route fixture');}},
 '@/lib/rate-limit':{enforceMappedRateLimit:async()=>({limitedResponse:null,headers:{}})},
 '@/lib/crm':{listCrmTeam:async()=>[]},'@/lib/crm-push':{pushConfigured:()=>false},
 '@/lib/follow-up-reminders':require('../src/lib/follow-up-reminders.ts')
};
function route(path){const module={exports:{}};const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;vm.runInNewContext('(function(require,module,exports){'+code+'\n})',{TextEncoder,Uint8Array,Date,Number,Error,Set,Promise})(id=>{assert(id in mocks,'Unexpected route dependency: '+id);return mocks[id];},module,module.exports);return module.exports;}
const revisionRoute=route('src/app/api/crm/revision/route.ts');
const follow=route('src/app/api/crm/follow-ups/route.ts'),drawing=route('src/app/api/crm/machine-drawings/route.ts'),operations=route('src/app/api/crm/operations/route.ts');
const req=(body,origin='https://spectrapackmachines.com')=>new NextRequest('https://spectrapackmachines.com/api/crm/machine-drawings',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
(async()=>{
 assert.equal((await follow.GET(new NextRequest('https://spectrapackmachines.com/api/crm/follow-ups'))).status,401);assert.equal(queries,0);
 assert.equal((await drawing.POST(req({}))).status,401);
 viewer={userId:'staff-a',canManageTeam:false};
 const r=await follow.GET(new NextRequest('https://spectrapackmachines.com/api/crm/follow-ups?mode=alarms&assignedTo=staff-b'));assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/private.*no-store/);const d=await r.json();assert.equal(d.userId,'staff-a');assert.deepEqual(d.reminders.map(x=>x.id),['own']);
 assert.equal((await drawing.POST(req({}))).status,403);assert.equal(pdfCalls,0);const before=queries;assert.equal((await operations.GET(new NextRequest('https://spectrapackmachines.com/api/crm/operations'))).status,403);assert.equal(queries,before);
 viewer={userId:'staff-b',canManageTeam:true};const own=await(await follow.GET(new NextRequest('https://spectrapackmachines.com/api/crm/follow-ups?mode=alarms'))).json();assert.deepEqual(own.reminders.map(x=>x.id),['other']);
 const spec={...MACHINE_DRAWING_EXAMPLES['l-sealer'],dimensionsConfirmed:true};assert.equal((await drawing.POST(req(spec,'https://foreign.example'))).status,403);assert.equal((await drawing.POST(req({...spec,dimensionsConfirmed:false}))).status,400);assert.equal((await drawing.POST(req({...spec,packLength:-1}))).status,400);
 const pdf=await drawing.POST(req(spec));assert.equal(pdf.status,200);assert.equal(pdf.headers.get('content-type'),'application/pdf');assert.match(pdf.headers.get('cache-control'),/no-store/);assert.match(pdf.headers.get('content-disposition'),/attachment/);assert.equal(pdfCalls,1);
 viewer={userId:'staff-a',canManageTeam:false,canViewAllLeads:false};
 const revisionRequest=new NextRequest('https://spectrapackmachines.com/api/crm/revision');
 const one=await (await revisionRoute.GET(revisionRequest)).json();assert.match(one.revision,/^[a-f0-9]{64}$/);assert.deepEqual(Object.keys(one).sort(),['revision','userId']);
 rows[2].name='Other account changed';const two=await(await revisionRoute.GET(revisionRequest)).json();assert.equal(two.revision,one.revision);rows[1].updated_at=new Date().toISOString();const three=await(await revisionRoute.GET(revisionRequest)).json();assert.notEqual(three.revision,one.revision);
 viewer=null;assert.equal((await revisionRoute.GET(revisionRequest)).status,401);assert.equal((await follow.GET(new NextRequest('https://spectrapackmachines.com/api/crm/follow-ups'))).status,401);
 console.log('PASS: actual route guards, private response headers, own-assignee isolation for staff and owner, closed-lead exclusion, ignored forged assignee, owner-only PDF/operations, foreign-origin rejection and dimension confirmation/validation. Isolated mocks only; no server started or production data changed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
