import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/admin-auth';
import { createManualCrmLead, getCrmWorkspace, getCrmAlertWorkspace } from '@/lib/crm';
import {
  CRM_PRIVATE_HEADERS,
  crmErrorResponse,
  crmHeaders,
  crmOriginResponse,
  crmUnauthorizedResponse,
  isTrustedCrmMutation,
  readCrmInput,
} from '@/lib/crm-http';
import { enforceMappedRateLimit } from '@/lib/rate-limit';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { getDeveloperAccess } from '@/lib/developer-access';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const viewer = await getAdminRequestContext(req);
  if (!viewer) return crmUnauthorizedResponse();

  try {
    if (req.nextUrl.searchParams.get('mode') === 'alerts') return NextResponse.json(await getCrmAlertWorkspace(viewer, Number(req.nextUrl.searchParams.get('offset') || '0')), {headers:CRM_PRIVATE_HEADERS});
    const workspace = await getCrmWorkspace(viewer, Number(req.nextUrl.searchParams.get('offset') || '0'));
    workspace.capabilities.permanentLeadDeletion = viewer.canManageTeam && (await getDeveloperAccess(await getServerSession(authOptions))).allowed;
    return NextResponse.json(workspace, { headers: CRM_PRIVATE_HEADERS });
  } catch (error) {
    return crmErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  const viewer = await getAdminRequestContext(req);
  if (!viewer) return crmUnauthorizedResponse();
  if (!isTrustedCrmMutation(req)) return crmOriginResponse();

  const rateLimit = await enforceMappedRateLimit(req, 'adminWrites');
  if (rateLimit.limitedResponse) return rateLimit.limitedResponse;

  try {
    const input = await readCrmInput(req);
    const lead = await createManualCrmLead(viewer, input);
    return NextResponse.json(
      { lead },
      { status: 201, headers: crmHeaders(rateLimit.headers) },
    );
  } catch (error) {
    return crmErrorResponse(error, rateLimit.headers);
  }
}
