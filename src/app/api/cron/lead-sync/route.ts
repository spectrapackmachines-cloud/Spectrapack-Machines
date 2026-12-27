import { NextRequest, NextResponse } from 'next/server';
import { secureEqual } from '@/lib/provider-webhooks';
import { CRM_PRIVATE_HEADERS } from '@/lib/crm-http';
import { recoverAdLeads } from '@/lib/ad-lead-recovery';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export async function GET(req: NextRequest) {
    const secret = process.env.CRON_SECRET || '';
    if (!secret || !secureEqual(req.headers.get('authorization') || '', `Bearer ${secret}`))
        return new NextResponse('Unauthorized', { status: 401, headers: CRM_PRIVATE_HEADERS });
    try {
        return NextResponse.json(await recoverAdLeads(), { headers: CRM_PRIVATE_HEADERS });
    }
    catch {
        return NextResponse.json({ error: 'Lead recovery unavailable; queued jobs retained.' }, { status: 503, headers: CRM_PRIVATE_HEADERS });
    }
}
export const POST = GET;
