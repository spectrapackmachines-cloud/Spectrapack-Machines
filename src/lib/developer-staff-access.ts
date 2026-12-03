import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { getAdminRequestContext } from './admin-auth';
import { getDeveloperAccess } from './developer-access';
import { getDeveloperPinState, isDeveloperPinUnlocked } from './developer-pin';
import { CRM_PRIVATE_HEADERS, crmUnauthorizedResponse } from './crm-http';

export async function getDeveloperStaffContext(req: NextRequest) {
  const viewer = await getAdminRequestContext(req);
  if (!viewer) return { response: crmUnauthorizedResponse(), viewer: null };
  if (!viewer.canManageTeam || !(await getDeveloperAccess()).allowed) {
    return { response: NextResponse.json({ error: 'Developer owner access required.' }, { status: 403, headers: CRM_PRIVATE_HEADERS }), viewer: null };
  }
  const pin = await getDeveloperPinState();
  if (!pin.available || !pin.configured || !(await isDeveloperPinUnlocked(viewer.userId, pin))) {
    return { response: NextResponse.json({ error: 'Unlock the developer PIN first.', code: 'DEVELOPER_PIN_REQUIRED' }, { status: 423, headers: CRM_PRIVATE_HEADERS }), viewer: null };
  }
  return { viewer, response: null };
}
