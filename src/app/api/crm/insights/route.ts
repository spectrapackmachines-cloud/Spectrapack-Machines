import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/admin-auth';
import { getCrmInsights } from '@/lib/crm';
import { CRM_PRIVATE_HEADERS, crmErrorResponse, crmUnauthorizedResponse } from '@/lib/crm-http';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const viewer = await getAdminRequestContext(req);
  if (!viewer) return crmUnauthorizedResponse();
  try { return NextResponse.json(await getCrmInsights(viewer), { headers:CRM_PRIVATE_HEADERS }); }
  catch (error) { return crmErrorResponse(error); }
}
