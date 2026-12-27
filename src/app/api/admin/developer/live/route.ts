import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth-options';
import { getDeveloperAccess } from '@/lib/developer-access';
import { getDeveloperPinState, isDeveloperPinUnlocked } from '@/lib/developer-pin';
import { CRM_PRIVATE_HEADERS } from '@/lib/crm-http';
import { getLiveGrowth } from '@/lib/growth-live';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!(await getDeveloperAccess(session)).allowed) return NextResponse.json({ error: 'Developer owner access required.' }, { status: 403, headers: CRM_PRIVATE_HEADERS });
  const pin = await getDeveloperPinState();
  if (!pin.available || !pin.configured || !(await isDeveloperPinUnlocked(String(session?.user?.id || ''), pin))) return NextResponse.json({ error: 'Unlock the developer PIN first.' }, { status: 423, headers: CRM_PRIVATE_HEADERS });
  try { return NextResponse.json(await getLiveGrowth(), { headers: CRM_PRIVATE_HEADERS }); }
  catch { return NextResponse.json({ error: 'Live reporting is temporarily unavailable.' }, { status: 503, headers: CRM_PRIVATE_HEADERS }); }
}
