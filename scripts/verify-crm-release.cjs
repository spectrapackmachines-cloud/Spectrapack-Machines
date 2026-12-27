const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const base=process.env.CRM_VERIFY_ORIGIN||'https://spectrapackmachines.com';
const result={checkedAt:new Date().toISOString(),origin:base,http:[],authenticated:{},apk:{}};
const jar=new Map();
async function request(path,init={},authenticated=false){
  const response=await fetch(base+path,{...init,redirect:'manual',headers:{...(authenticated?{Cookie:Array.from(jar,([k,v])=>`${k}=${v}`).join('; ')}:{}),...init.headers},signal:AbortSignal.timeout(45000)});
  if(authenticated)for(const cookie of response.headers.getSetCookie()){const pair=cookie.split(';')[0],index=pair.indexOf('=');jar.set(pair.slice(0,index),pair.slice(index+1));}
  return response;
}
async function main(){
  for(const [path,status]of [['/',200],['/admin/login',200],['/admin/mobile',307],['/api/crm',401],['/api/crm/insights',401],['/api/crm/mobile/push',401]]){
    const response=await request(path);result.http.push({path,status:response.status});await response.arrayBuffer();assert.equal(response.status,status,path);
  }
  const credential=JSON.parse(fs.readFileSync('.tmp/developer-dkpandeya12-login.json','utf8'));
  const csrf=await(await request('/api/auth/csrf',{},true)).json();
  await request('/api/auth/callback/credentials',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({csrfToken:csrf.csrfToken,email:credential.email,password:credential.password,json:'true',callbackUrl:base+'/admin/mobile'})},true);
  const session=await(await request('/api/auth/session',{},true)).json();assert.equal(session.user?.id,credential.id);assert.equal(session.user?.role,'owner');
  const workspaceResponse=await request('/api/crm',{},true);assert.equal(workspaceResponse.status,200);const workspace=await workspaceResponse.json();
  const overview=await request('/api/crm/insights',{},true);assert.equal(overview.status,200);const insights=await overview.json();
  assert.equal(insights.total,workspace.totalLeadCount);assert.equal(insights.sources.reduce((sum,source)=>sum+source.total,0),insights.total);
  assert.equal(insights.sources.reduce((sum,source)=>sum+source.today,0),insights.today);
  assert.ok(insights.veryInterested<=insights.total);assert.ok(insights.today<=insights.week);
  const lead=workspace.leads[0];assert.ok(lead);
  const share=await request(`/api/crm/leads/${lead.id}/share`,{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:'{}'},true);
  assert.equal(share.status,200);const payload=await share.json();
  for(const field of [lead.name,lead.phone,lead.email,'Received:','Requirement:','Assigned to:','Customer message / submitted details:'])if(field)assert.ok(payload.text.includes(field));
  const crossOrigin=await request(`/api/crm/leads/${lead.id}/share`,{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://example.invalid'},body:'{}'},true);assert.equal(crossOrigin.status,403);
  const anonymous=await request(`/api/crm/leads/${lead.id}/share`,{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:'{}'});assert.equal(anonymous.status,401);
  const settings=await request('/api/crm/mobile/push',{},true);assert.equal(settings.status,200);const push=await settings.json();
  assert.equal(push.configured,true,'Live Firebase sender settings are incomplete');
  const client=JSON.parse(fs.readFileSync('.tmp/crm-release/firebase-client-env.json','utf8'));
  assert.ok(push.config?.projectId===client.FIREBASE_PROJECT_ID && push.config?.applicationId===client.FIREBASE_ANDROID_APP_ID && push.config?.senderId===client.FIREBASE_SENDER_ID && push.config?.apiKey===client.FIREBASE_ANDROID_API_KEY,'Live Android Firebase configuration differs from the registered app');
  assert.ok(!JSON.stringify(push).includes('PRIVATE KEY'),'Server key must not be returned to the app');
  result.authenticated={developerLogin:true,sharePreview:true,shareCrossOriginDenied:true,shareAnonymousDenied:true,leadCount:insights.total,today:insights.today,week:insights.week,veryInterested:insights.veryInterested,pushConfigured:push.configured};
  const releaseResponse=await request('/downloads/android-release.json');assert.equal(releaseResponse.status,200);const release=await releaseResponse.json();assert.equal(release.versionCode,4);assert.equal(new URL(release.url).origin,base);
  const download=await request(new URL(release.url).pathname);assert.equal(download.status,200);const bytes=Buffer.from(await download.arrayBuffer());
  const hash=crypto.createHash('sha256').update(bytes).digest('hex');assert.equal(hash,release.sha256);assert.equal(hash,crypto.createHash('sha256').update(fs.readFileSync('artifacts/android/Spectra-CRM-1.3.0.apk')).digest('hex'));
  fs.writeFileSync('artifacts/android/verified-public-1.3.0.apk',bytes);
  result.apk={url:release.url,version:release.versionName,bytes:bytes.length,sha256:hash,hashVerified:true,contentType:download.headers.get('content-type'),contentDisposition:download.headers.get('content-disposition'),manifestCacheControl:releaseResponse.headers.get('cache-control')};
  fs.writeFileSync('.tmp/crm-release/live-verification.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}
main().catch(error=>{result.error=error instanceof assert.AssertionError?error.message:'Live verification could not complete.';fs.writeFileSync('.tmp/crm-release/live-verification.json',JSON.stringify(result,null,2));console.error(result.error);process.exitCode=1;});
