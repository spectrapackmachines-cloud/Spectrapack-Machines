import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/admin-auth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { CRM_PRIVATE_HEADERS, crmUnauthorizedResponse } from '@/lib/crm-http';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const viewer = await getAdminRequestContext(req);
  if (!viewer) return crmUnauthorizedResponse();
  const {data,error} = await getSupabaseAdmin().rpc('crm_employee_progress', {p_actor_id:viewer.userId,p_owner_access:viewer.canViewAllLeads});
  if (error) return NextResponse.json({error:'Work summary is temporarily unavailable.'},{status:503,headers:CRM_PRIVATE_HEADERS});
  return NextResponse.json(data,{headers:CRM_PRIVATE_HEADERS});
}
