import {NextRequest,NextResponse} from 'next/server';
import {getAdminRequestContext} from '@/lib/admin-auth';
import {CRM_PRIVATE_HEADERS,crmUnauthorizedResponse} from '@/lib/crm-http';
import {getSupabaseAdmin} from '@/lib/supabase';
import {listCrmTeam} from '@/lib/crm';
import {buildCrmOperations} from '@/lib/crm-operations';
import {pushConfigured} from '@/lib/crm-push';
import {currentCrmRelease} from '@/lib/crm-release';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){
 const viewer=await getAdminRequestContext(req);if(!viewer)return crmUnauthorizedResponse();
 if(!viewer.canManageTeam)return NextResponse.json({error:'Admin access required.'},{status:403,headers:CRM_PRIVATE_HEADERS});
 try{
  const db=getSupabaseAdmin(),rows:Parameters<typeof buildCrmOperations>[0]=[];
  for(let offset=0;;offset+=1000){const{data,error}=await db.from('leads').select('id,assigned_to,status,temperature,next_follow_up_at,quotation_sent_at,created_at,last_contacted_at,estimated_value').order('id').range(offset,offset+999).abortSignal(AbortSignal.timeout(15000));if(error)throw error;rows.push(...data);if(data.length<1000)break;}
  const [team,phones,pending,retrying]=await Promise.all([listCrmTeam(viewer),db.from('crm_mobile_devices').select('user_id').eq('enabled',true).gt('expires_at',new Date().toISOString()),db.from('crm_mobile_push_jobs').select('id',{count:'exact',head:true}).neq('status','sent'),db.from('crm_mobile_push_jobs').select('id',{count:'exact',head:true}).neq('status','sent').gt('attempts',1)]);
  if(phones.error||pending.error||retrying.error)throw Error('Alert status unavailable');
  return NextResponse.json({...buildCrmOperations(rows,team,(phones.data||[]).map(p=>p.user_id)),notifications:{configured:pushConfigured(),activePhones:phones.data?.length||0,pending:pending.count||0,retrying:retrying.count||0},release:currentCrmRelease()},{headers:CRM_PRIVATE_HEADERS});
 }catch{return NextResponse.json({error:'Team action centre is temporarily unavailable.'},{status:503,headers:CRM_PRIVATE_HEADERS});}
}
