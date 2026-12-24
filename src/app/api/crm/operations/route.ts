import { NextRequest,NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/admin-auth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { listCrmTeam } from '@/lib/crm';
import { crmErrorResponse,crmHeaders,crmUnauthorizedResponse } from '@/lib/crm-http';
import { pushConfigured } from '@/lib/crm-push';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){
  const viewer=await getAdminRequestContext(req);if(!viewer)return crmUnauthorizedResponse();
  if(!viewer.canManageTeam)return NextResponse.json({error:'Team action centre is for admins and the developer owner.'},{status:403,headers:crmHeaders()});
  try{
    const db=getSupabaseAdmin(),now=Date.now(),team=await listCrmTeam(viewer);
    type Row={assigned_to:string|null;status:string;next_follow_up_at:string|null;quotation_sent_at:string|null;created_at:string;last_contacted_at:string|null;estimated_value:number|null};
    const rows:Row[]=[];let truncated=false;
    for(let offset=0;offset<20_000;offset+=1000){const {data,error}=await db.from('leads').select('assigned_to,status,next_follow_up_at,quotation_sent_at,created_at,last_contacted_at,estimated_value').or('temperature.is.null,temperature.neq.bogus').order('id').range(offset,offset+999);if(error)throw error;rows.push(...(data||[]));if((data?.length||0)<1000)break;if(offset===19_000)truncated=true;}
    const open=(row:Row)=>!['won','lost','spam'].includes(row.status),overdue=(row:Row)=>open(row)&&!!row.next_follow_up_at&&Date.parse(row.next_follow_up_at)<now;
    const attention=rows.filter(open),quoted=(row:Row)=>!!row.quotation_sent_at||row.status==='quoted';
    const devices=await db.from('crm_mobile_devices').select('user_id').eq('enabled',true).gt('expires_at',new Date(now).toISOString());
    const queued=await db.from('crm_mobile_push_jobs').select('id',{count:'exact',head:true}).neq('status','sent');
    const retrying=await db.from('crm_mobile_push_jobs').select('id',{count:'exact',head:true}).neq('status','sent').gt('attempts',1);
    return NextResponse.json({asOf:new Date(now).toISOString(),truncated,total:rows.length,open:attention.length,overdue:rows.filter(overdue).length,unassigned:attention.filter(r=>!r.assigned_to).length,missingFollowUp:attention.filter(r=>!r.next_follow_up_at).length,quotationFollowUps:attention.filter(r=>quoted(r)&&(!r.next_follow_up_at||overdue(r))).length,untouched48h:attention.filter(r=>!r.last_contacted_at&&Date.parse(r.created_at)<now-2*86_400_000).length,pipelineValue:attention.reduce((sum,r)=>sum+(Number.isFinite(Number(r.estimated_value))?Number(r.estimated_value):0),0),team:team.filter(m=>m.active).map(m=>{const mine=rows.filter(r=>r.assigned_to===m.userId);return {id:m.userId,name:m.displayName,open:mine.filter(open).length,overdue:mine.filter(overdue).length,missingFollowUp:mine.filter(r=>open(r)&&!r.next_follow_up_at).length,won:mine.filter(r=>r.status==='won').length,phoneRegistered:devices.error?null:(devices.data||[]).some(d=>d.user_id===m.userId)};}),notifications:{configured:pushConfigured(),healthAvailable:!devices.error&&!queued.error&&!retrying.error,registeredPhones:devices.data?.length||0,pending:queued.count,retrying:retrying.count}}, {headers:crmHeaders()});
  }catch(error){return crmErrorResponse(error);}
}
