import 'server-only';
import { dispatchCrmPush } from './crm-push';
import { getSupabaseAdmin } from './supabase';
import { cleanLeadText as text, leadRecord as record, normalizeAdLead, googleApiLead, type AdLead, type AdLeadProvider } from './ad-lead-payloads';
export type AdLeadEvent = {
    provider: AdLeadProvider;
    externalId: string;
    payload: {
        kind: 'lead';
        lead: AdLead;
    } | {
        kind: 'meta-reference';
        pageId: string;
        leadId: string;
    } | {
        kind: 'google-api';
        row: Record<string, unknown>;
    };
};
type InboxJob = {
    id: string;
    provider: AdLeadProvider;
    external_id: string;
    payload: AdLeadEvent['payload'];
    claim_token: string;
};
export async function enqueueAdLeads(events: AdLeadEvent[]): Promise<string[]> {
    if (!events.length)
        return [];
    const ids: string[] = [];
    for (let offset = 0; offset < events.length; offset += 100) {
        const { data, error } = await getSupabaseAdmin().rpc('crm_enqueue_ad_leads', { p_events: events.slice(offset, offset + 100) }).abortSignal(AbortSignal.timeout(8000));
        if (error || !Array.isArray(data))
            throw new Error('Lead inbox storage unavailable; retry delivery.');
        ids.push(...data);
    }
    return ids;
}
async function metaGet(path: string, token: string, params: Record<string, string>, deadlineAt: number) {
    const remaining = deadlineAt - Date.now();
    if (remaining < 1000)
        throw new Error('Worker deadline reached.');
    const version = process.env.META_GRAPH_VERSION || '';
    if (!/^v\d+\.\d+$/.test(version) || !token)
        throw new Error('Meta credentials unavailable.');
    const url = new URL(`https://graph.facebook.com/${version}/${path}`);
    url.search = new URLSearchParams(params).toString();
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(Math.min(8000, remaining)) });
    const body = await response.json().catch(() => ({}));
    if (!response.ok)
        throw new Error('Meta lead request failed.');
    return record(body);
}
async function metaLead(pageId: string, leadId: string, pageTokens: Map<string, string>, deadlineAt: number): Promise<AdLead> {
    if (!/^\d{1,40}$/.test(pageId) || !/^\d{1,40}$/.test(leadId))
        throw new Error('Invalid Meta lead reference.');
    const token = process.env.META_LEADS_ACCESS_TOKEN || '';
    let pageToken = pageTokens.get(pageId), after = '';
    const seen = new Set<string>();
    for (let page = 0; !pageToken && page < 20; page++) {
        const body = await metaGet('me/accounts', token, { fields: 'id,access_token', limit: '100', ...(after ? { after } : {}) }, deadlineAt);
        const found = (Array.isArray(body.data) ? body.data : []).map(record).find(p => text(p.id, 40) === pageId);
        if (found)
            pageToken = text(found.access_token, 10000);
        const paging = record(body.paging);
        const next = text(record(paging.cursors).after, 500);
        if (!paging.next || !next || seen.has(next))
            break;
        seen.add(next);
        after = next;
    }
    if (!pageToken)
        throw new Error('Meta Page access unavailable.');
    pageTokens.set(pageId, pageToken);
    const lead = await metaGet(leadId, pageToken, { fields: 'id,form_id,ad_id,created_time,field_data' }, deadlineAt);
    const fields = new Map<string, string>();
    for (const raw of Array.isArray(lead.field_data) ? lead.field_data : []) {
        const field = record(raw);
        const key = text(field.name, 100).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        const value = text(Array.isArray(field.values) ? field.values[0] : null, 1000);
        if (key && value)
            fields.set(key, value);
    }
    const formId = text(lead.form_id, 160), adId = text(lead.ad_id, 100);
    // Keep campaign attribution when available, with a small independent budget.
    // Reporting/permission failures must never prevent storing the customer's lead.
    let campaignId = '', campaignName = '';
    if (/^\d{1,40}$/.test(adId) && deadlineAt - Date.now() > 3000) {
        try {
            const ad = await metaGet(adId, process.env.META_ADS_ACCESS_TOKEN || token, { fields: 'campaign_id,campaign{name}' }, Math.min(deadlineAt - 1000, Date.now() + 2000));
            campaignId = text(ad.campaign_id, 160);
            campaignName = text(record(ad.campaign).name, 300);
        }
        catch { /* Lead ingestion remains available without optional campaign details. */ }
    }
    return normalizeAdLead(fields, { campaignId, formId, description: `Meta lead form ${formId}; submitted ${text(lead.created_time,100) || 'date unavailable'}; campaign ${campaignName || campaignId || 'unresolved'}; ad ${adId || 'unresolved'}.` });
}
export async function processAdLeadInbox(options: {
    ids?: string[];
    deadlineAt?: number;
    limit?: number;
} = {}) {
    const deadlineAt = options.deadlineAt || Date.now() + 15000;
    const result = { processed: 0, pending: 0 };
    const pageTokens = new Map<string, string>();
    for (let i = 0; i < (options.limit || 5) && Date.now() < deadlineAt - 1500; i++) {
        const db = getSupabaseAdmin();
        // Claim just one job at a time, so a slow request never strands a whole batch.
        const { data, error } = await db.rpc('crm_claim_ad_leads', { p_ids: options.ids || null, p_limit: 1 }).abortSignal(AbortSignal.timeout(5000));
        if (error)
            throw new Error('Lead inbox worker unavailable.');
        const job = (data as InboxJob[] | null)?.[0];
        if (!job)
            break;
        let savedLeadId: string | null = null;
        try {
            const existing = await db.from('crm_external_leads').select('lead_id').eq('provider', job.provider).eq('external_id', job.external_id).abortSignal(AbortSignal.timeout(5000)).maybeSingle();
            if (existing.error)
                throw new Error('CRM lead lookup unavailable.');
            if (existing.data?.lead_id)
                savedLeadId = existing.data.lead_id;
            if (!savedLeadId) {
                const lead = job.payload.kind === 'meta-reference'
                    ? await metaLead(job.payload.pageId, job.payload.leadId, pageTokens, deadlineAt - 1000) : job.payload.kind === 'google-api' ? googleApiLead(job.payload.row).lead : job.payload.lead;
                if (!lead?.name || (!lead.email && !lead.phone))
                    throw new Error('Lead contact unavailable.');
                const saved = await db.rpc('crm_ingest_external_lead', { p_provider: job.provider, p_external_id: job.external_id, p_lead: lead }).abortSignal(AbortSignal.timeout(8000));
                if (saved.error || typeof saved.data !== 'string')
                    throw new Error('CRM lead storage unavailable.');
                savedLeadId = saved.data;
            }
        }
        catch {
            result.pending++;
        }
        const finished = await db.rpc('crm_finish_ad_lead', { p_id: job.id, p_claim_token: job.claim_token, p_lead_id: savedLeadId }).abortSignal(AbortSignal.timeout(5000));
        if (finished.error || finished.data !== true)
            throw new Error('Lead inbox acknowledgement unavailable; lease will expire safely.');
        if (savedLeadId) {
            result.processed++;
            await dispatchCrmPush(savedLeadId,deadlineAt);
        }
    }
    return result;
}
/** Best effort for immediate CRM visibility; durable cron retries are independent. */
export async function tryProcessAdLeads(ids: string[]) {
    try {
        return await processAdLeadInbox({ ids, limit: Math.min(ids.length, 3), deadlineAt: Date.now() + 12000 });
    }
    catch {
        return { processed: 0, pending: ids.length };
    }
}
