import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/admin-auth';
import { appReleaseAnnouncement } from '@/lib/crm-app-releases';
import { CRM_PRIVATE_HEADERS, crmUnauthorizedResponse, crmErrorResponse } from '@/lib/crm-http';

export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  if (!await getAdminRequestContext(req)) return crmUnauthorizedResponse();
  try { return NextResponse.json(appReleaseAnnouncement(), {headers:CRM_PRIVATE_HEADERS}); }
  catch (error) { return crmErrorResponse(error); }
}
