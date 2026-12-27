import { NextRequest, NextResponse } from 'next/server';
import { readWebhookBody, secureEqual, verifyMetaSignature } from '@/lib/provider-webhooks';
import { CRM_PRIVATE_HEADERS } from '@/lib/crm-http';
import { enqueueAdLeads, tryProcessAdLeads, type AdLeadEvent } from '@/lib/ad-lead-inbox';
import { cleanLeadText as text, leadRecord as record } from '@/lib/ad-lead-payloads';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const fail = (status: number, message: string) => new NextResponse(message, { status, headers: CRM_PRIVATE_HEADERS });
export async function GET(req: NextRequest) {
    const mode = req.nextUrl.searchParams.get('hub.mode') || '', token = req.nextUrl.searchParams.get('hub.verify_token') || '', challenge = req.nextUrl.searchParams.get('hub.challenge') || '';
    const expected = process.env.META_LEAD_WEBHOOK_VERIFY_TOKEN || '';
    if (mode !== 'subscribe' || !expected || !secureEqual(token, expected) || !challenge || challenge.length > 500)
        return fail(403, 'Webhook verification rejected');
    return new NextResponse(challenge, { headers: { ...CRM_PRIVATE_HEADERS, 'Content-Type': 'text/plain' } });
}
export async function POST(req: NextRequest) {
    const secret = process.env.META_APP_SECRET || '';
    if (!secret)
        return fail(503, 'Meta lead webhook is not configured');
    let raw: string;
    try {
        raw = await readWebhookBody(req);
    }
    catch {
        return fail(413, 'Payload too large');
    }
    if (!verifyMetaSignature(raw, req.headers.get('x-hub-signature-256') || '', secret))
        return fail(403, 'Signature rejected');
    let payload: Record<string, unknown>;
    try {
        payload = record(JSON.parse(raw));
        if (!Object.keys(payload).length)
            throw new Error();
    }
    catch {
        return fail(400, 'Invalid JSON payload');
    }
    if (payload.object !== 'page')
        return NextResponse.json({ received: true }, { headers: CRM_PRIVATE_HEADERS });
    const events: AdLeadEvent[] = [];
    for (const rawEntry of Array.isArray(payload.entry) ? payload.entry : []) {
        const entry = record(rawEntry), pageId = text(entry.id, 40);
        if (!/^\d{1,40}$/.test(pageId))
            continue;
        if (process.env.META_LEAD_PAGE_ID && pageId !== process.env.META_LEAD_PAGE_ID.trim())
            continue;
        for (const rawChange of Array.isArray(entry.changes) ? entry.changes : []) {
            const change = record(rawChange), value = record(change.value), leadId = text(value.leadgen_id, 200);
            if (change.field !== 'leadgen' || !/^\d{1,40}$/.test(leadId))
                continue;
            events.push({ provider: 'meta-ads', externalId: leadId, payload: { kind: 'meta-reference', pageId, leadId } });
        }
    }
    try {
        const ids = await enqueueAdLeads(events);
        // Acknowledgement follows durable storage, even when the immediate worker fails.
        if (ids.length)
            await tryProcessAdLeads(ids);
        return NextResponse.json({ received: true }, { headers: CRM_PRIVATE_HEADERS });
    }
    catch {
        return fail(503, 'Lead inbox unavailable; retry delivery');
    }
}
