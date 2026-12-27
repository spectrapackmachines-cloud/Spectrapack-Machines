import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/admin-auth';
import { getCrmLeadShare } from '@/lib/crm';
import { canShareCrmLead } from '@/lib/crm-presentation';
import { CRM_PRIVATE_HEADERS, crmErrorResponse, crmOriginResponse, crmUnauthorizedResponse, isTrustedCrmMutation } from '@/lib/crm-http';
import { enforceMappedRateLimit } from '@/lib/rate-limit';
export async function POST(req: NextRequest, { params }: { params:{id:string} }) {
  const viewer = await getAdminRequestContext(req);
  if (!viewer) return crmUnauthorizedResponse();
  if (!canShareCrmLead(viewer)) return NextResponse.json({error:'Only admins and the developer owner can share lead details.'},{status:403,headers:CRM_PRIVATE_HEADERS});
  if (!isTrustedCrmMutation(req)) return crmOriginResponse();
  const limit = await enforceMappedRateLimit(req,'adminWrites');
  if (limit.limitedResponse) return limit.limitedResponse;
  try { return NextResponse.json({text:await getCrmLeadShare(viewer,params.id)}, {headers:CRM_PRIVATE_HEADERS}); }
  catch (error) { return crmErrorResponse(error); }
}
