import { NextRequest, NextResponse } from 'next/server';
import { secureEqual, readWebhookBody } from '@/lib/provider-webhooks';
import { CRM_PRIVATE_HEADERS } from '@/lib/crm-http';
import { enqueueAdLeads, tryProcessAdLeads } from '@/lib/ad-lead-inbox';
import { cleanLeadText as text, googleWebhookLead, leadRecord as record, type AdLead } from '@/lib/ad-lead-payloads';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const fail = (status: number, message: string) => new NextResponse(message, { status, headers: CRM_PRIVATE_HEADERS });
export async function POST(req: NextRequest) {
    const key = process.env.GOOGLE_ADS_LEAD_WEBHOOK_KEY || '';
    if (!key)
        return fail(503, 'Google Ads lead webhook is not configured');
    if (!req.headers.get('content-type')?.includes('application/json'))
        return fail(415, 'Unsupported payload');
    let raw: string;
    try {
        raw = await readWebhookBody(req);
    }
    catch {
        return fail(413, 'Payload too large');
    }
    let payload: Record<string, unknown>;
    try {
        payload = record(JSON.parse(raw));
        if (!Object.keys(payload).length)
            throw new Error();
    }
    catch {
        return fail(400, 'Invalid JSON payload');
    }
    if (!secureEqual(text(payload.google_key, 500), key))
        return fail(403, 'Webhook key rejected');
    const externalId = text(payload.lead_id, 200);
    if (!externalId)
        return fail(400, 'Lead ID is required');
    if (payload.is_test === true)
        return NextResponse.json({ received: true, test: true }, { headers: CRM_PRIVATE_HEADERS });
    let lead: AdLead;
    try {
        lead = googleWebhookLead(payload);
    }
    catch {
        return fail(400, 'Lead must include a name and contact method');
    }
    try {
        // Store contact data, never the Google webhook key.
        const ids = await enqueueAdLeads([{ provider: 'google-ads', externalId, payload: { kind: 'lead', lead } }]);
        await tryProcessAdLeads(ids);
        return NextResponse.json({ received: true }, { headers: CRM_PRIVATE_HEADERS });
    }
    catch {
        return fail(503, 'Lead inbox unavailable; retry delivery');
    }
}
