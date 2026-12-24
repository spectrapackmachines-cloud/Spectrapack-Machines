import { NextRequest, NextResponse } from 'next/server';
import { secureEqual } from '@/lib/provider-webhooks';
import { campaignWorkerToken, runMachineCampaign } from '@/lib/machine-campaign-worker';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;
const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
export async function POST(request: NextRequest) {
  const token = campaignWorkerToken();
  if (!token || !secureEqual(request.headers.get('authorization') || '', `Bearer ${token}`)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers });
  try {
    const result = await runMachineCampaign();
    return NextResponse.json(result, { status: result.attention ? 503 : 200, headers });
  } catch {
    return NextResponse.json({ error: 'Campaign worker unavailable; inspect campaign status before retrying.' }, { status: 503, headers });
  }
}
