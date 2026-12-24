import { createHmac, randomUUID } from 'node:crypto';
import { getSupabaseAdmin } from './supabase';
import { MACHINE_CAMPAIGN, MACHINE_CAMPAIGN_ID, campaignPromotion } from './machine-blog-campaign';

export const CAMPAIGN_CONTROL_KEY = 'machine_blog_campaign_control';
export const CAMPAIGN_FACEBOOK_PAGE = '1390346030827532';
export const campaignReceiptKey = (slug: string) => `machine_campaign_facebook_${slug}`;
export function campaignWorkerToken(secret = process.env.NEXTAUTH_SECRET || '') {
  return secret ? createHmac('sha256', secret).update('spectra-pack:machine-blog-campaign:v1').digest('hex') : '';
}

// A unique database claim is written BEFORE contacting Facebook. An ambiguous
// response stays claimed for review, never automatically retried and duplicated.
export async function runMachineCampaign(now = Date.now(), dependencies?: { db?: ReturnType<typeof getSupabaseAdmin>; fetchImpl?: typeof fetch }) {
  const db = dependencies?.db || getSupabaseAdmin();
  const request = dependencies?.fetchImpl || fetch;
  const { data: control, error: controlError } = await db.from('site_settings').select('json_value').eq('key', CAMPAIGN_CONTROL_KEY).maybeSingle();
  if (controlError) throw new Error('Campaign control unavailable');
  if (control?.json_value?.campaignId !== MACHINE_CAMPAIGN_ID || control?.json_value?.facebookEnabled !== true) return { enabled: false, published: 0, attention: 0 };
  if (process.env.META_LEAD_PAGE_ID !== CAMPAIGN_FACEBOOK_PAGE) throw new Error('Campaign page configuration mismatch');
  const credential = process.env.META_LEADS_ACCESS_TOKEN || '';
  if (!credential) throw new Error('Facebook credential unavailable');
  const due = MACHINE_CAMPAIGN.filter(article => Date.parse(article.publishAt) <= now);
  if (!due.length) return { enabled: true, published: 0, attention: 0, due: 0 };
  const { data: receipts, error: receiptError } = await db.from('site_settings').select('key,json_value').like('key', 'machine_campaign_facebook_%').limit(500);
  if (receiptError) throw new Error('Campaign receipts unavailable');
  const known = new Set((receipts || []).map(receipt => receipt.key));
  const pending = due.filter(article => !known.has(campaignReceiptKey(article.slug))).slice(0, 2);
  let attention = (receipts || []).filter(receipt => receipt.json_value?.status !== 'published').length;
  if (!pending.length) return { enabled: true, published: 0, attention, due: due.length };
  const version = /^v\d+\.\d+$/.test(process.env.META_GRAPH_VERSION || '') ? process.env.META_GRAPH_VERSION! : 'v22.0';
  const graph = `https://graph.facebook.com/${version}`;
  const pageResponse = await request(`${graph}/${CAMPAIGN_FACEBOOK_PAGE}?fields=id,access_token`, { headers: { Authorization: `Bearer ${credential}` }, cache: 'no-store', signal: AbortSignal.timeout(12000) });
  const page = await pageResponse.json();
  if (!pageResponse.ok || page.id !== CAMPAIGN_FACEBOOK_PAGE || typeof page.access_token !== 'string') throw new Error('Facebook page authorization unavailable');
  let published = 0;
  for (const article of pending) {
    const promotion = campaignPromotion(article);
    // Do not promote a page before the deployed public article is readable.
    const visible = await request(promotion.canonical, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000) });
    if (!visible.ok) continue;
    const html = await visible.text();
    if (!html.includes(article.slug) || !html.includes('datePublished')) continue;
    const key = campaignReceiptKey(article.slug);
    const claim = randomUUID();
    const startedAt = new Date(now).toISOString();
    const { error: claimError } = await db.from('site_settings').insert({ key, value: claim, label: 'Machine blog Facebook delivery', json_value: { campaignId: MACHINE_CAMPAIGN_ID, slug: article.slug, status: 'claimed', startedAt } });
    if (claimError?.code === '23505') continue;
    if (claimError) throw new Error('Campaign delivery claim unavailable');
    try {
      const response = await request(`${graph}/${CAMPAIGN_FACEBOOK_PAGE}/feed`, {
        method: 'POST', headers: { Authorization: `Bearer ${page.access_token}` },
        body: new URLSearchParams({ message: promotion.facebook.message, link: promotion.facebook.link }),
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      const accepted = response.ok && typeof result.id === 'string' && result.id.startsWith(`${CAMPAIGN_FACEBOOK_PAGE}_`);
      const { error: writeError } = await db.from('site_settings').update({ json_value: {
        campaignId: MACHINE_CAMPAIGN_ID, slug: article.slug, startedAt,
        status: accepted ? 'published' : 'needs_review',
        ...(accepted ? { providerId: result.id, deliveredAt: new Date().toISOString() } : { providerStatus: response.status, providerCode: Number(result.error?.code) || null }),
      } }).eq('key', key).eq('value', claim);
      if (writeError) { attention++; break; }
      if (accepted) published++; else { attention++; break; }
    } catch {
      // The provider may have accepted a timed-out request. Keep the claim.
      attention++;
      break;
    }
  }
  return { enabled: true, published, attention, due: due.length };
}
