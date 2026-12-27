import 'server-only';
import { dispatchCrmPush } from './crm-push';
import { getSupabaseAdmin } from './supabase';
import { syncMetaLeadBatch } from './meta-lead-import';
import { enqueueAdLeads, processAdLeadInbox, type AdLeadEvent } from './ad-lead-inbox';
import { leadProviderId, leadRecord as record, type AdLeadProvider } from './ad-lead-payloads';
type GoogleCursor = {
    since: string;
    until: string;
    pageToken: string;
    offset: number;
};
const day = (date: Date) => date.toISOString().slice(0, 10);
async function googleRecovery(cursorValue: unknown, deadlineAt: number) {
    const refresh = process.env.GOOGLE_ADS_REFRESH_TOKEN || '', clientId = process.env.GOOGLE_ADS_CLIENT_ID || '', clientSecret = process.env.GOOGLE_ADS_CLIENT_SECRET || '';
    if (!refresh || !clientId || !clientSecret)
        throw new Error('Google Ads OAuth is not connected.');
    const account = (process.env.GOOGLE_ADS_CUSTOMER_ID || '').replace(/-/g, ''), version = process.env.GOOGLE_ADS_API_VERSION || 'v26';
    if (!/^\d{10}$/.test(account) || !/^v\d+$/.test(version))
        throw new Error('Invalid Google Ads account configuration.');
    const previous = record(cursorValue);
    const since = day(new Date(Date.now() - 30 * 86400000)), until = day(new Date());
    const cursor: GoogleCursor = typeof previous.since === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(previous.since) && typeof previous.until === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(previous.until) && typeof previous.pageToken === 'string' && Number.isSafeInteger(previous.offset) && Number(previous.offset) >= 0
        ? previous as GoogleCursor : { since, until, pageToken: '', offset: 0 };
    const timeout = () => { const left = deadlineAt - Date.now(); if (left < 1000)
        throw new Error('Google recovery deadline reached.'); return AbortSignal.timeout(Math.min(left, 10000)); };
    const auth = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', client_id: clientId, client_secret: clientSecret, refresh_token: refresh }), signal: timeout() });
    const tokens = await auth.json();
    if (!auth.ok || typeof tokens.access_token !== 'string')
        throw new Error('Google OAuth refresh failed.');
    const headers: Record<string, string> = { Authorization: `Bearer ${tokens.access_token}`, 'Content-Type': 'application/json' };
    if (process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID)
        headers['login-customer-id'] = process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID.replace(/-/g, '');
    const query = `SELECT lead_form_submission_data.id, lead_form_submission_data.campaign, lead_form_submission_data.asset, lead_form_submission_data.lead_form_submission_fields, lead_form_submission_data.custom_lead_form_submission_fields, lead_form_submission_data.submission_date_time FROM lead_form_submission_data WHERE lead_form_submission_data.submission_date_time >= '${cursor.since} 00:00:00' AND lead_form_submission_data.submission_date_time <= '${cursor.until} 23:59:59' ORDER BY lead_form_submission_data.submission_date_time DESC, lead_form_submission_data.id`;
    const response = await fetch(`https://googleads.googleapis.com/${version}/customers/${account}/googleAds:search`, { method: 'POST', headers, body: JSON.stringify({ query, ...(cursor.pageToken ? { pageToken: cursor.pageToken } : {}) }), signal: timeout() });
    const body = await response.json();
    if (!response.ok)
        throw new Error('Google lead recovery request failed.');
    const rows: unknown[] = Array.isArray(body.results) ? body.results : [];
    let queued = 0;
    while (cursor.offset < rows.length && Date.now() < deadlineAt - 3000) {
        const chunk = rows.slice(cursor.offset, cursor.offset + 50);
        const events: AdLeadEvent[] = chunk.map(raw => { const row = record(raw), externalId = leadProviderId(record(row.leadFormSubmissionData).id); if (!externalId)
            throw new Error('Google returned a lead without its ID.'); return { provider: 'google-ads', externalId, payload: { kind: 'google-api', row } }; });
        await enqueueAdLeads(events);
        cursor.offset += chunk.length;
        queued += chunk.length;
    }
    if (cursor.offset < rows.length)
        return { cursor, queued };
    return { cursor: body.nextPageToken ? { ...cursor, pageToken: String(body.nextPageToken), offset: 0 } : null, queued };
}
async function recoverProvider(provider: AdLeadProvider, deadlineAt: number) {
    const db = getSupabaseAdmin();
    const claim = await db.rpc('crm_claim_lead_recovery', { p_provider: provider }).abortSignal(AbortSignal.timeout(5000));
    if (claim.error)
        throw new Error('Lead recovery state unavailable.');
    const lease = claim.data?.[0];
    if (!lease)
        return { provider, status: 'busy_or_waiting' };
    try {
        const result = provider === 'meta-ads'
            ? await syncMetaLeadBatch(typeof lease.cursor === 'string' ? lease.cursor : null, { notify: false, limit: 10, deadlineAt }).then(batch => ({ cursor: batch.nextCursor, queued: batch.imported || 0 }))
            : await googleRecovery(lease.cursor, deadlineAt);
        const saved = await db.rpc('crm_finish_lead_recovery', { p_provider: provider, p_claim_token: lease.claim_token, p_cursor: result.cursor, p_ok: true }).abortSignal(AbortSignal.timeout(5000));
        if (saved.error || saved.data !== true)
            throw new Error('Recovery checkpoint not saved.');
        return { provider, status: 'ok', recovered: result.queued, more: result.cursor !== null };
    }
    catch {
        await db.rpc('crm_finish_lead_recovery', { p_provider: provider, p_claim_token: lease.claim_token, p_cursor: null, p_ok: false }).abortSignal(AbortSignal.timeout(5000));
        return { provider, status: 'retry_pending' };
    }
}
export async function recoverAdLeads() {
    const deadlineAt = Date.now() + 48000;
    const first = await processAdLeadInbox({ limit: 5, deadlineAt: Date.now() + 10000 });
    const providers = [];
    for (const provider of ['meta-ads', 'google-ads'] as const) {
        if (Date.now() > deadlineAt - 5000)
            break;
        providers.push(await recoverProvider(provider, Math.min(deadlineAt - 3000, Date.now() + 15000)));
    }
    const last = Date.now() < deadlineAt - 3000 ? await processAdLeadInbox({ limit: 5, deadlineAt }) : { processed: 0, pending: 0 };
    const phoneAlerts=await dispatchCrmPush(undefined,Math.max(Date.now()+5000,deadlineAt));
    return { inbox: { processed: first.processed + last.processed, pending: first.pending + last.pending }, providers,phoneAlerts };
}
