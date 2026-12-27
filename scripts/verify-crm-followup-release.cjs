const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
require('@next/env').loadEnvConfig(process.cwd());
const {createClient}=require('@supabase/supabase-js');
const base=process.env.CRM_VERIFY_ORIGIN||'https://spectrapackmachines.com';
const jar=new Map(),result={checkedAt:new Date().toISOString(),origin:base};
async function request(path,init={},auth=false){
 const r=await fetch(base+path,{...init,redirect:'manual',headers:{...(auth?{Cookie:[...jar].map(([k,v])=>`${k}=${v}`).join('; ')}:{}),...init.headers},signal:AbortSignal.timeout(45000)});
 if(auth)for(const cookie of r.headers.getSetCookie()){const pair=cookie.split(';')[0],i=pair.indexOf('=');jar.set(pair.slice(0,i),pair.slice(i+1));}return r;
}
async function main(){
 assert.equal((await request('/api/crm/progress')).status,401);
 const credential=JSON.parse(fs.readFileSync('.tmp/developer-dkpandeya12-login.json'));
 const csrf=await(await request('/api/auth/csrf',{},true)).json();
 await request('/api/auth/callback/credentials',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({csrfToken:csrf.csrfToken,email:credential.email,password:credential.password,json:'true',callbackUrl:base+'/admin/leads'})},true);
 const session=await(await request('/api/auth/session',{},true)).json();assert.equal(session.user?.id,credential.id);
 const progress=await request('/api/crm/progress',{},true);assert.equal(progress.status,200);assert.match(progress.headers.get('cache-control'),/private.*no-store/);const data=await progress.json();
 for(const key of ['assignedTotal','assignedToday','contactedToday','contactedYesterday','untouched','pending','won','quotationsSent'])assert.equal(typeof data[key],'number',key);
 assert.ok(data.pending<=data.assignedTotal);assert.ok(data.won<=data.assignedTotal);
 const w=await request('/api/crm',{},true);assert.equal(w.status,200);const workspace=await w.json();assert.ok(workspace.leads.length);assert.ok('quotationSentAt' in workspace.leads[0] && 'assignedAt' in workspace.leads[0]);
 const pushSettings=await request('/api/crm/mobile/push',{},true);assert.equal(pushSettings.status,200);assert.equal((await pushSettings.json()).configured,true);
 const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SECRET_KEY,{auth:{persistSession:false}});
 const {data:staff,error}=await db.from('admin_users').select('user_id,role,email,display_name').eq('active',true).in('role',['staff','sales','employee']);assert.equal(error,null);
 for(const person of staff){const scoped=await db.rpc('crm_employee_progress',{p_actor_id:person.user_id,p_owner_access:false});assert.equal(scoped.error,null);const actual=await db.from('leads').select('id',{count:'exact',head:true}).eq('assigned_to',person.user_id);assert.equal(actual.error,null);assert.equal(scoped.data.assignedTotal,actual.count);}
 result.authenticated={ownerSummary:true,leadFields:true,staffScopesChecked:staff.length,totalLeads:workspace.totalLeadCount};
 const operations=await request('/api/crm/operations',{},true);assert.equal(operations.status,200);const ops=await operations.json();assert.equal(ops.total,workspace.totalLeadCount);assert.ok(ops.overdue<=ops.open);assert.ok(Array.isArray(ops.team));assert.equal(ops.notifications.configured,true);assert.doesNotMatch(JSON.stringify(ops),/fcm_token|secret_hash|PRIVATE KEY/);
 const releaseResponse=await request('/api/crm/release',{},true);assert.equal(releaseResponse.status,200);const currentRelease=await releaseResponse.json();assert.equal(currentRelease.androidVersion,'1.5.0');assert.equal(currentRelease.desktopVersion,'1.2.0');assert.ok(currentRelease.id);
 assert.equal((await request('/api/crm/operations')).status,401);assert.equal((await request('/api/crm/release')).status,401);
 if(staff[0]){const {encode}=require('next-auth/jwt');const person=staff[0];const token=await encode({secret:process.env.NEXTAUTH_SECRET||process.env.AUTH_SECRET,token:{id:person.user_id,email:person.email,name:person.display_name,role:person.role},maxAge:60});const headers={Cookie:`__Secure-next-auth.session-token=${token}`};assert.equal((await request('/api/crm/release',{headers})).status,200);assert.equal((await request('/api/crm/operations',{headers})).status,403);result.authenticated.staffOperationsDenied=true;}
 result.advanced={operations:true,release:currentRelease.id,overdue:ops.overdue,quotationFollowUps:ops.quotationFollowUps,registeredPhones:ops.notifications.activePhones};
 const local=JSON.parse(fs.readFileSync('public/downloads/android-release.json','utf8').replace(/^\uFEFF/,''));const manifestResponse=await request('/downloads/android-release.json');assert.equal(manifestResponse.status,200);const manifest=await manifestResponse.json();assert.equal(manifest.versionCode,local.versionCode);assert.equal(manifest.versionName,local.versionName);assert.equal(manifest.sha256,local.sha256);
 const apk=await request(new URL(manifest.url).pathname);assert.equal(apk.status,200);const bytes=Buffer.from(await apk.arrayBuffer());assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),manifest.sha256);
 const desktopResponse=await request('/downloads/desktop-release.json');assert.equal(desktopResponse.status,200);const desktop=await desktopResponse.json();assert.equal(desktop.versionName,JSON.parse(fs.readFileSync('public/downloads/desktop-release.json')).versionName);
 const published=await(await fetch(`https://api.github.com/repos/spectrapackmachines-cloud/Spectrapack-Machines/releases/tags/crm-${manifest.versionName}`)).json();assert.equal(published.draft,false);assert.equal(published.assets.length,6);
 const verified=[];for(const suffix of ['Setup','Portable']){const name=`Spectra-CRM-Desktop-${desktop.versionName}-x64-${suffix}.exe`;const asset=published.assets.find(a=>a.name===name);assert.ok(asset);const digest=crypto.createHash('sha256').update(fs.readFileSync('artifacts/desktop/'+name)).digest('hex');assert.equal(asset.digest,'sha256:'+digest);const head=await fetch(asset.browser_download_url,{method:'HEAD',signal:AbortSignal.timeout(30000)});assert.equal(head.status,200);verified.push({name,sha256:digest,bytes:asset.size});}
 result.downloads={android:{version:manifest.versionName,bytes:bytes.length,sha256:manifest.sha256},windows:verified,release:published.html_url};
 const queue=await db.from('crm_mobile_push_jobs').select('id',{count:'exact',head:true}).eq('kind','follow_up');assert.equal(queue.error,null);result.followUpJobs=queue.count;
 fs.writeFileSync('.tmp/crm-advanced-live-verification.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}
main().catch(e=>{console.error(e instanceof assert.AssertionError?e.message:'Live follow-up verification failed: '+e.message);process.exitCode=1;});
