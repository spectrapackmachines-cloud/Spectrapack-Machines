const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
const crypto=require('node:crypto');
const {NextRequest,NextResponse}=require('next/server');
function load(file,mocks,context={}) {
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;
  const mod={exports:{}};
  vm.runInNewContext(`(function(require,module,exports){${code}\n})`,{console,Date,Buffer,AbortSignal,URLSearchParams,Response,Promise,Set,Map,...context})(id=>{assert.ok(id in mocks,`Unexpected dependency ${id}`);return mocks[id];},mod,mod.exports);
  return mod.exports;
}
const helpers=load('src/lib/app-updates.ts',{});
const releases=load('src/lib/crm-app-releases.ts',{'node:crypto':crypto,'./app-updates':helpers,'../../public/downloads/android-release.json':require('../public/downloads/android-release.json'),'../../public/downloads/desktop-release.json':require('../public/downloads/desktop-release.json')});
assert.equal(helpers.compareAppVersions('1.10.0','1.9.9'),1);
assert.equal(helpers.compareAppVersions('1.4.0','1.4.0'),0);
assert.equal(helpers.compareAppVersions('1.2.2','1.4.0'),-1);
assert.equal(helpers.compareAppVersions('invalid','1.4.0'),null);
assert.equal(helpers.nativeAppIdentity(undefined,'Mozilla/5.0 Windows Chrome'),null);
assert.equal(helpers.nativeAppIdentity(undefined,'Mozilla SpectraDesktop/1.2.2').platform,'desktop');
assert.equal(helpers.nativeAppIdentity(undefined,'Mozilla SpectraCRM/1.5.1').platform,'android');
for(const platform of ['desktop','android']) {
  const release=releases.currentAppRelease(platform);
  assert.ok(helpers.readAppRelease(release,platform));
  for(const url of ['https://attacker.invalid/update.exe',release.url+'?redirect=1',release.url.replace('https:','http:')])assert.equal(helpers.readAppRelease({...release,url},platform),null);
}
const announcement=releases.appReleaseAnnouncement(),event=releases.androidReleaseEvent();
assert.equal(announcement.id,'desktop-1.4.1');
assert.equal(announcement.releases.android.versionName,'1.6.1');
assert.match(event.id,/^[a-f0-9-]{36}$/);
assert.equal(event.id,releases.androidReleaseEvent().id);
assert.ok(!JSON.stringify(event).includes('phone'));
let viewer=null,broadcastCalls=0,trusted=true;
const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const http={'CRM_PRIVATE_HEADERS':headers,crmUnauthorizedResponse:()=>NextResponse.json({error:'Sign in'},{status:401,headers}),crmOriginResponse:()=>NextResponse.json({error:'Origin'},{status:403,headers}),crmErrorResponse:()=>NextResponse.json({error:'Unavailable'},{status:503,headers}),isTrustedCrmMutation:()=>trusted,readCrmInput:req=>req.json()};
const auth={getAdminRequestContext:async()=>viewer};
const route=load('src/app/api/crm/release/route.ts',{'next/server':{NextRequest,NextResponse},'@/lib/admin-auth':auth,'@/lib/crm-app-releases':releases,'@/lib/crm-http':http});
const broadcast=load('src/app/api/admin/app-updates/notify/route.ts',{'next/server':{NextRequest,NextResponse},'@/lib/admin-auth':auth,'@/lib/crm-types':{isCrmOwnerRole:role=>['admin','owner'].includes(role)},'@/lib/crm-policy':{isCrmUuid:value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value)},'@/lib/crm-app-releases':releases,'@/lib/crm-push':{dispatchAppReleasePush:async()=>{broadcastCalls++;return {configured:true,sent:1,failed:0};}},'@/lib/rate-limit':{enforceMappedRateLimit:async()=>({})},'@/lib/crm-http':http});
const request=()=>new NextRequest('https://spectrapackmachines.com/api/admin/app-updates/notify',{method:'POST',body:JSON.stringify({releaseId:'android-1.6.1'}),headers:{'Content-Type':'application/json'}});
async function main(){
  assert.equal((await route.GET(new NextRequest('https://spectrapackmachines.com/api/crm/release'))).status,401);
  assert.equal((await broadcast.POST(request())).status,401);
  viewer={userId:'test-staff',role:'staff'};
  const notice=await route.GET(new NextRequest('https://spectrapackmachines.com/api/crm/release'));
  assert.equal(notice.status,200);assert.match(notice.headers.get('cache-control'),/private.*no-store/);
  assert.equal((await broadcast.POST(request())).status,403);assert.equal(broadcastCalls,0);
  viewer={userId:'test-admin',role:'admin'};trusted=false;
  assert.equal((await broadcast.POST(request())).status,403);assert.equal(broadcastCalls,0);
  trusted=true;assert.equal((await broadcast.POST(request())).status,200);assert.equal(broadcastCalls,1);

  const device={id:'12345678-1234-4123-a123-123456789abc',user_id:'test-staff',fcm_token:'synthetic-device-token',enabled:true,secret_hash:crypto.createHash('sha256').update('s'.repeat(43)).digest('hex')};
  let active=true,role='staff',fail=false,sends=[];
  const db={from(table){
    const filters={};
    const q={select(){return q},eq(key,value){filters[key]=value;return q},gt(){return q},order(){return q},limit(){return q},
      async maybeSingle(){assert.equal(table,'crm_mobile_devices');return {data:filters.id===device.id&&filters.secret_hash===device.secret_hash?device:null};},
      then(resolve,reject){assert.equal(table,'crm_mobile_devices');return Promise.resolve({data:[device],error:null}).then(resolve,reject);}};
    return q;
  }};
  const env={FIREBASE_PROJECT_ID:'synthetic',FIREBASE_ANDROID_APP_ID:'synthetic',FIREBASE_ANDROID_API_KEY:'synthetic',FIREBASE_SENDER_ID:'synthetic',FIREBASE_CLIENT_EMAIL:'synthetic@example.test',FIREBASE_PRIVATE_KEY:'synthetic-key'};
  const push=load('src/lib/crm-push.ts',{'server-only':{},'node:crypto':{...crypto,createSign:()=>({update(){return this},sign:()=> 'synthetic-signature'})},'./supabase':{getSupabaseAdmin:()=>db},'./admin-identity':{getConfiguredEnvAdmin:()=>null},'./admin-users':{getAdminUserByUserId:async()=>({userId:'test-staff',active,role})},'./crm-types':{isCrmAccessRole:role=>['staff','admin'].includes(role)},'./crm-policy':{isCrmUuid:value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value)},'./crm-push-policy':{canReceiveLeadPush:()=>false},'./crm-followups':{validFollowUpPush:()=>false},'./crm-app-releases':releases},{process:{env},fetch:async(url,options)=>{
    if(url==='https://oauth2.googleapis.com/token')return Response.json({access_token:'synthetic-provider-token',expires_in:3600});
    assert.equal(url,'https://fcm.googleapis.com/v1/projects/synthetic/messages:send');
    sends.push(JSON.parse(options.body));
    return Response.json(fail?{error:{}}:{name:'synthetic-message'},{status:fail?503:200});
  }});
  const key=device.id+'.'+'s'.repeat(43);
  assert.equal((await push.resolvePushEvent(key,event.id)).kind,'release');
  assert.equal(await push.resolvePushEvent(device.id+'.'+'x'.repeat(43),event.id),null);
  active=false;assert.equal(await push.resolvePushEvent(key,event.id),null);active=true;
  role='revoked-role';assert.equal(await push.resolvePushEvent(key,event.id),null);role='staff';
  const sent=await push.dispatchAppReleasePush();assert.equal(sent.sent,1);assert.equal(sent.failed,0);
  assert.equal(Object.keys(sends[0].message.data).join(','),'eventId');assert.equal(sends[0].message.data.eventId,event.id);
  assert.equal(sends[0].message.android.collapse_key,event.id);
  active=false;assert.equal((await push.dispatchAppReleasePush()).skipped,1);assert.equal(sends.length,1);active=true;
  fail=true;const failed=await push.dispatchAppReleasePush();assert.equal(failed.sent,0);assert.equal(failed.failed,1);assert.equal(failed.nextCursor,null);assert.equal(failed.hasMore,true);
  console.log('PASS: version ordering, app targeting, trusted downloads, private release API, broadcast permissions, bound-device release receipt, generic push payload and truthful retry counts.');
}
main().catch(error=>{console.error(error);process.exitCode=1});
