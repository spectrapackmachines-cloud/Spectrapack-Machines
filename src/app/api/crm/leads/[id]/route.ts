import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/admin-auth';
import { updateCrmLead } from '@/lib/crm';
import {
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
import { getDeveloperPinState, isDeveloperPinUnlocked } from '@/lib/developer-pin';
import { getSupabaseAdmin } from '@/lib/supabase';
import { isCrmUuid } from '@/lib/crm-policy';

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const headers = crmHeaders();
  const session = await getServerSession(authOptions);
  if (!(await getDeveloperAccess(session)).allowed) return NextResponse.json({ error: 'Only the developer owner can permanently delete leads.' }, { status: 403, headers });
  if (!isTrustedCrmMutation(req)) return crmOriginResponse();
  const pin = await getDeveloperPinState();
  if (!pin.available || !pin.configured || !(await isDeveloperPinUnlocked(String(session?.user?.id || ''), pin))) return NextResponse.json({ error: 'Unlock your developer PIN to delete this lead.', code: 'DEVELOPER_PIN_REQUIRED' }, { status: 423, headers });
  const limit = await enforceMappedRateLimit(req, 'adminWrites');
  if (limit.limitedResponse) return limit.limitedResponse;
  try {
    const input = await readCrmInput(req, 2048);
    if (!isCrmUuid(params.id) || typeof input.confirmation !== 'string' || !input.confirmation.trim() || input.confirmation.length > 200) return NextResponse.json({ error: 'Enter the lead name to confirm deletion.' }, { status: 400, headers });
    const result = await getSupabaseAdmin().rpc('crm_permanently_delete_lead', { p_lead_id: params.id, p_expected_name: input.confirmation, p_actor_id: session!.user!.id }).abortSignal(AbortSignal.timeout(15000));
    if (result.error) {
      if (result.error.code === 'P0002') return NextResponse.json({ error: 'Lead no longer exists. Refresh the CRM.' }, { status: 404, headers });
      if (result.error.code === '22023') return NextResponse.json({ error: 'Lead name changed or confirmation does not match. Refresh and try again.' }, { status: 409, headers });
      if (result.error.code === '42501') return NextResponse.json({ error: 'Developer access is no longer active.' }, { status: 403, headers });
      return NextResponse.json({ error: 'Permanent deletion could not complete. Check the database migration and retry.' }, { status: 503, headers });
    }
    if (typeof result.data !== 'string' || result.data.toLowerCase() !== params.id.toLowerCase()) return NextResponse.json({ error: 'Deletion could not be verified. Refresh the CRM before retrying.' }, { status: 503, headers });
    return NextResponse.json({ deleted: true, id: params.id }, { headers });
  } catch (error) { return crmErrorResponse(error); }
}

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
    const lead = await updateCrmLead(viewer, params.id, input);
    return NextResponse.json({ lead }, { headers: crmHeaders(rateLimit.headers) });
  } catch (error) {
    return crmErrorResponse(error, rateLimit.headers);
  }
}
