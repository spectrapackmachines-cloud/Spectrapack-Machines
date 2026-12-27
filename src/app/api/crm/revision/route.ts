import { NextRequest,NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { getAdminRequestContext } from '@/lib/admin-auth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { applyCrmLeadScope } from '@/lib/crm-policy';
import { CRM_PRIVATE_HEADERS,crmErrorResponse,crmUnauthorizedResponse } from '@/lib/crm-http';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){
  const viewer=await getAdminRequestContext(req);if(!viewer)return crmUnauthorizedResponse();
  try{
    const db=getSupabaseAdmin();
    let leads=db.from('leads').select('id,updated_at',{count:'exact'}).order('updated_at',{ascending:false,nullsFirst:false}).order('id').limit(1);
    let activities=db.from('lead_activities').select('id,created_at,leads!inner(assigned_to)',{count:'exact'}).order('created_at',{ascending:false}).order('id').limit(1);
    leads=applyCrmLeadScope(leads,viewer);activities=applyCrmLeadScope(activities,viewer,'leads');
    const [l,a,t]=await Promise.all([leads,activities,db.from('admin_users').select('user_id,role,active,display_name').order('user_id')]);
    if(l.error||a.error||t.error)throw new Error('CRM change check unavailable.');
    const revision=createHash('sha256').update(JSON.stringify([viewer,l.count,l.data,a.count,a.data,t.data])).digest('hex');
    return NextResponse.json({userId:viewer.userId,revision},{headers:CRM_PRIVATE_HEADERS});
  }catch(error){return crmErrorResponse(error);}
}
