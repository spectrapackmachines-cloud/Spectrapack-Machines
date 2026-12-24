import 'server-only';
import { createHash, randomBytes, createSign } from 'node:crypto';
import { getSupabaseAdmin } from './supabase';
import { getConfiguredEnvAdmin } from './admin-identity';
import { getAdminUserByUserId } from './admin-users';
import { isCrmAccessRole, type CrmViewer } from './crm-types';
import { isCrmUuid } from './crm-policy';
import { canReceiveLeadPush } from './crm-push-policy';
import { validFollowUpPush } from './crm-followups';
import { androidReleaseEvent } from './crm-app-releases';

export function firebaseClientConfig() {
  const projectId=process.env.FIREBASE_PROJECT_ID,applicationId=process.env.FIREBASE_ANDROID_APP_ID,apiKey=process.env.FIREBASE_ANDROID_API_KEY,senderId=process.env.FIREBASE_SENDER_ID;
  return projectId && applicationId && apiKey && senderId ? {projectId,applicationId,apiKey,senderId} : null;
}
export const pushConfigured = () => Boolean(firebaseClientConfig() && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY);
const hash = (value:string) => createHash('sha256').update(value).digest('hex');
async function activeUser(userId:string) {
  const owner=getConfiguredEnvAdmin();
  if(owner?.id===userId) return {userId,role:owner.role,active:true};
  return getAdminUserByUserId(userId);
}

export async function registerPushDevice(viewer:CrmViewer, input:Record<string,unknown>) {
  if (!pushConfigured()) throw new Error('Phone alerts need Firebase configuration.');
  if (!isCrmUuid(input.deviceId) || typeof input.token!=='string' || !/^[\w:.-]{20,4096}$/.test(input.token)) throw new Error('Invalid phone registration.');
  const db=getSupabaseAdmin(), secret=randomBytes(32).toString('base64url');
  const {data:prior,error:priorError}=await db.from('crm_mobile_devices').select('registered_at').eq('user_id',viewer.userId).eq('device_id',input.deviceId).maybeSingle();
  if(priorError)throw new Error('Phone alerts database migration is required.');
  // A phone belongs to one signed-in account. Reusing a device/token revokes the prior account binding.
  const {error:removeError}=await db.from('crm_mobile_devices').delete().or(`device_id.eq.${input.deviceId},fcm_token.eq.${input.token}`);
  if(removeError) throw new Error('Phone alerts database migration is required.');
  const {data,error}=await db.from('crm_mobile_devices').insert({user_id:viewer.userId,device_id:input.deviceId,fcm_token:input.token,secret_hash:hash(secret),registered_at:prior?.registered_at || new Date().toISOString(),expires_at:new Date(Date.now()+30*86400000).toISOString()}).select('id').single();
  if(error)throw new Error('Could not register phone alerts.');
  return {deviceKey:`${data.id}.${secret}`,expiresAt:new Date(Date.now()+30*86400000).toISOString()};
}

async function deviceFromKey(key:string) {
  const [id,secret,...extra]=key.split('.');
  if(extra.length||!isCrmUuid(id)||!secret||!/^[\w-]{43}$/.test(secret))return null;
  const {data,error}=await getSupabaseAdmin().from('crm_mobile_devices').select('*').eq('id',id).eq('secret_hash',hash(secret)).eq('enabled',true).gt('expires_at',new Date().toISOString()).maybeSingle();
  if(error||!data)return null;
  const user=await activeUser(data.user_id);
  return user?.active ? {device:data,user} : null;
}

export async function refreshPushToken(key:string,token:unknown) {
  if(typeof token!=='string'||!/^[\w:.-]{20,4096}$/.test(token))return false;
  const binding=await deviceFromKey(key);if(!binding)return false;
  const {error}=await getSupabaseAdmin().from('crm_mobile_devices').update({fcm_token:token}).eq('id',binding.device.id).eq('secret_hash',binding.device.secret_hash);
  return !error;
}
export async function revokePushDevice(viewer:CrmViewer,deviceId:unknown) {
  if(!isCrmUuid(deviceId))return;
  const {error}=await getSupabaseAdmin().from('crm_mobile_devices').delete().eq('user_id',viewer.userId).eq('device_id',deviceId);
  if(error)throw new Error('Could not disable phone alerts.');
}
export async function resolvePushEvent(key:string,eventId:string) {
  if(!isCrmUuid(eventId))return null;
  const binding=await deviceFromKey(key);if(!binding)return null;
  const release=androidReleaseEvent();
  if(eventId===release.id)return isCrmAccessRole(binding.user.role)?release:null;
  const db=getSupabaseAdmin();
  const {data:job}=await db.from('crm_mobile_push_jobs').select('id,lead_id,kind,assignee_id,created_at,follow_up_at').eq('id',eventId).gte('created_at',new Date(Date.now()-86400000).toISOString()).maybeSingle();
  if(!job || Date.parse(job.created_at)<Date.parse(binding.device.registered_at))return null;
  const {data:lead}=await db.from('leads').select('assigned_to,status,next_follow_up_at,temperature').eq('id',job.lead_id).maybeSingle();
  if(!lead||!canReceiveLeadPush(binding.user,job,lead)||!validFollowUpPush(job,lead))return null;
  return {id:job.id,kind:job.kind,leadId:job.lead_id,title:job.kind==='follow_up'?'Your follow-up is due':job.kind==='assigned'?'A lead was assigned to you':'New Spectra CRM lead',body:job.kind==='follow_up'?`Scheduled for ${new Date(job.follow_up_at!).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})} IST. Open CRM to contact this lead.`:'Open CRM to view the requirement and follow up.'};
}

let accessToken:{value:string;expires:number}|null=null;
async function googleAccessToken() {
  if(accessToken && accessToken.expires>Date.now()+60000)return accessToken.value;
  const now=Math.floor(Date.now()/1000), encode=(value:unknown)=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const body=`${encode({alg:'RS256',typ:'JWT'})}.${encode({iss:process.env.FIREBASE_CLIENT_EMAIL,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600})}`;
  const signature=createSign('RSA-SHA256').update(body).sign((process.env.FIREBASE_PRIVATE_KEY||'').replace(/\\n/g,'\n'),'base64url');
  const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:`${body}.${signature}`}),signal:AbortSignal.timeout(8000)});
  const result=await response.json();if(!response.ok||typeof result.access_token!=='string')throw new Error('FCM authentication failed');
  accessToken={value:result.access_token,expires:Date.now()+Number(result.expires_in||3600)*1000};return accessToken.value;
}

/** Transactional outbox, with fresh role/assignment checks on send and on receipt. No customer data goes through FCM. */
export async function dispatchCrmPush(leadId?:string,deadline=Date.now()+15000) {
  const result={sent:0,failed:0};if(!pushConfigured())return result;
  const db=getSupabaseAdmin();
  try {
    for(let count=0;count<10 && Date.now()<deadline-5000;count++) {
      const {data:jobs,error}=await db.rpc('claim_crm_mobile_push',{p_lead_id:leadId||null});
      if(error)throw new Error('Push queue unavailable');
      const job=jobs?.[0];if(!job)break;
      try {
        const {data:lead,error:leadError}=await db.from('leads').select('assigned_to,status,next_follow_up_at,temperature').eq('id',job.lead_id).maybeSingle();
        if(leadError)throw new Error('Lead lookup unavailable');
        const {data:devices,error:deviceError}=await db.from('crm_mobile_devices').select('*').eq('enabled',true).gt('expires_at',new Date().toISOString()).lte('registered_at',job.created_at);
        if(deviceError)throw new Error('Device lookup unavailable');
        if(lead && validFollowUpPush(job,lead) && Date.parse(job.created_at)>Date.now()-86400000) for(const device of devices||[]) {
          if(Date.now()>deadline-4000)throw new Error('Push deadline');
          const user=await activeUser(device.user_id);
          if(!user||!canReceiveLeadPush(user,job,lead))continue;
          const response=await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(process.env.FIREBASE_PROJECT_ID!)}/messages:send`,{method:'POST',headers:{Authorization:`Bearer ${await googleAccessToken()}`,'Content-Type':'application/json'},body:JSON.stringify({message:{token:device.fcm_token,data:{eventId:job.id},android:{priority:'high',ttl:'86400s'}}}),signal:AbortSignal.timeout(8000)});
          if(!response.ok) {
            const failure=await response.json().catch(()=>({}));
            const unregistered=failure.error?.details?.some((detail:{errorCode?:string})=>detail.errorCode==='UNREGISTERED');
            if(unregistered) { await db.from('crm_mobile_devices').delete().eq('id',device.id);continue; }
            if(response.status===401)accessToken=null;
            throw new Error('FCM delivery failed');
          }
          result.sent++;
        }
        const {error:ackError}=await db.from('crm_mobile_push_jobs').update({status:'sent',locked_until:null}).eq('id',job.id).eq('claim_token',job.claim_token);
        if(ackError)throw new Error('Push acknowledgement failed');
      } catch {
        result.failed++;
        await db.from('crm_mobile_push_jobs').update({status:'pending',locked_until:new Date(Date.now()+Math.min(60,2**Math.min(job.attempts,6))*60000).toISOString()}).eq('id',job.id).eq('claim_token',job.claim_token);
      }
    }
  } catch { result.failed++; console.error('Phone notification queue unavailable; jobs retained.'); }
  return result;
}

/** Owner-requested release announcement, with no customer data or lead outbox writes. */
export async function dispatchAppReleasePush(cursor?:string,deadline=Date.now()+40000) {
  const result={configured:pushConfigured(),checked:0,sent:0,skipped:0,invalid:0,failed:0,nextCursor:cursor||null as string|null,hasMore:false};
  if(!result.configured)return result;
  const db=getSupabaseAdmin();
  let query=db.from('crm_mobile_devices').select('id,user_id,fcm_token').eq('enabled',true).gt('expires_at',new Date().toISOString()).order('id').limit(21);
  if(cursor)query=query.gt('id',cursor);
  const {data,error}=await query;
  if(error)throw new Error('Phone registration lookup unavailable.');
  const devices=data||[],batch=devices.slice(0,20),event=androidReleaseEvent();
  let processed=0;
  for(const device of batch) {
    if(Date.now()>deadline-9000)break;
    try {
      const user=await activeUser(device.user_id);
      result.checked++;
      if(!user?.active || !isCrmAccessRole(user.role))result.skipped++;
      else {
        const response=await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(process.env.FIREBASE_PROJECT_ID!)}/messages:send`,{method:'POST',headers:{Authorization:`Bearer ${await googleAccessToken()}`,'Content-Type':'application/json'},body:JSON.stringify({message:{token:device.fcm_token,data:{eventId:event.id},android:{priority:'high',ttl:'86400s',collapse_key:event.id}}}),signal:AbortSignal.timeout(8000)});
        if(response.ok)result.sent++;
        else {
          const failure=await response.json().catch(()=>({}));
          if(failure.error?.details?.some((detail:{errorCode?:string})=>detail.errorCode==='UNREGISTERED')) {
            const removed=await db.from('crm_mobile_devices').delete().eq('id',device.id);
            if(removed.error)throw new Error('Expired registration cleanup unavailable.');
            result.invalid++;
          } else {if(response.status===401)accessToken=null;throw new Error('Release push delivery failed.');}
        }
      }
      result.nextCursor=device.id;processed++;
    } catch {result.failed++;break;}
  }
  result.hasMore=processed<batch.length || devices.length>batch.length;
  return result;
}
