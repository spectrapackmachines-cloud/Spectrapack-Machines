const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
async function main(){
  const sender=JSON.parse(fs.readFileSync('.tmp/crm-release/firebase-sender.json','utf8'));
  assert.equal(sender.project_id,'spectra-crm-5c768');assert.equal(sender.client_email,'spectra-crm-notifications@spectra-crm-5c768.iam.gserviceaccount.com');
  const now=Math.floor(Date.now()/1000),encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const header=encode({alg:'RS256',typ:'JWT'}),claims=encode({iss:sender.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
  const body=`${header}.${claims}`,signature=crypto.createSign('RSA-SHA256').update(body).sign(sender.private_key,'base64url');
  const auth=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:`${body}.${signature}`}),signal:AbortSignal.timeout(15000)});
  const token=await auth.json();assert.equal(auth.status,200,'Google sender authentication failed');assert.equal(typeof token.access_token,'string');
  // Explicit validate_only: verifies the FCM send permission without delivering any notification.
  const check=await fetch(`https://fcm.googleapis.com/v1/projects/${sender.project_id}/messages:send`,{method:'POST',headers:{Authorization:`Bearer ${token.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({validate_only:true,message:{topic:'crm-config-validation',data:{eventId:'00000000-0000-4000-8000-000000000000'},android:{priority:'high',ttl:'86400s'}}}),signal:AbortSignal.timeout(15000)});
  const result={checkedAt:new Date().toISOString(),project:sender.project_id,senderAuthentication:true,fcmValidateOnlyStatus:check.status,deliveredNotifications:0};
  fs.writeFileSync('.tmp/crm-release/fcm-validation.json',JSON.stringify(result,null,2));assert.equal(check.status,200,'FCM validation failed; check the project role/API activation');console.log(JSON.stringify(result,null,2));
}
main().catch(error=>{console.error(error instanceof assert.AssertionError?error.message:'FCM sender verification unavailable.');process.exitCode=1;});
