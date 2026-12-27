import { NextRequest, NextResponse } from 'next/server';
import { getDeveloperStaffContext } from '@/lib/developer-staff-access';
import { listCrmTeam, updateCrmTeamMember, CrmValidationError } from '@/lib/crm';
import { canChangeStaffPassword, staffPasswordError } from '@/lib/staff-password-policy';
import { CRM_PRIVATE_HEADERS, crmErrorResponse, crmHeaders, crmOriginResponse, isTrustedCrmMutation, readCrmInput } from '@/lib/crm-http';
import { enforceMappedRateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const context = await getDeveloperStaffContext(req);
    if (context.response) return context.response;
    const staff = (await listCrmTeam(context.viewer)).filter(member => canChangeStaffPassword(member, context.viewer.userId));
    return NextResponse.json({ staff }, { headers: CRM_PRIVATE_HEADERS });
  } catch (error) { return crmErrorResponse(error); }
}

export async function POST(req: NextRequest) {
  try {
    const context = await getDeveloperStaffContext(req);
    if (context.response) return context.response;
    if (!isTrustedCrmMutation(req)) return crmOriginResponse();
    const rateLimit = await enforceMappedRateLimit(req, 'adminWrites');
    if (rateLimit.limitedResponse) return rateLimit.limitedResponse;
    try {
      const input = await readCrmInput(req, 4096);
      const error = staffPasswordError(input.userId, input.password);
      if (error) throw new CrmValidationError(error);
      const member = await updateCrmTeamMember(context.viewer, input.userId as string, { password: input.password });
      return NextResponse.json({ notice: `Password changed for ${member.displayName}. Use the new password at their next sign-in.` }, { headers: crmHeaders(rateLimit.headers) });
    } catch (error) { return crmErrorResponse(error, rateLimit.headers); }
  } catch (error) { return crmErrorResponse(error); }
}
