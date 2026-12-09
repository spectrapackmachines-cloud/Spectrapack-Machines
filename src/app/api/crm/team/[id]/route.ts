import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/admin-auth';
import { updateCrmTeamMember } from '@/lib/crm';
import {
  crmErrorResponse,
  crmHeaders,
  crmOriginResponse,
  crmUnauthorizedResponse,
  isTrustedCrmMutation,
  readCrmInput,
} from '@/lib/crm-http';
import { enforceMappedRateLimit } from '@/lib/rate-limit';
import { getDeveloperStaffContext } from '@/lib/developer-staff-access';

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  const viewer = await getAdminRequestContext(req);
  if (!viewer) return crmUnauthorizedResponse();
  if (!isTrustedCrmMutation(req)) return crmOriginResponse();

  const rateLimit = await enforceMappedRateLimit(req, 'adminWrites');
  if (rateLimit.limitedResponse) return rateLimit.limitedResponse;

  try {
    const input = await readCrmInput(req);
    if (input.password !== undefined) {
      const developer = await getDeveloperStaffContext(req);
      if (developer.response) return developer.response;
    }
    const member = await updateCrmTeamMember(viewer, params.id, input);
    return NextResponse.json({ member }, { headers: crmHeaders(rateLimit.headers) });
  } catch (error) {
    return crmErrorResponse(error, rateLimit.headers);
  }
}
