import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/admin-auth';
import { isCrmOwnerRole } from '@/lib/crm-types';
import { CRM_PRIVATE_HEADERS } from '@/lib/crm-http';
import { MACHINE_CAMPAIGN, MACHINE_CAMPAIGN_ID, campaignPromotion } from '@/lib/machine-blog-campaign';
import { getSupabaseAdmin } from '@/lib/supabase';
import { CAMPAIGN_CONTROL_KEY, campaignReceiptKey } from '@/lib/machine-campaign-worker';

export const dynamic = 'force-dynamic';
export async function GET(request: NextRequest) {
  const viewer = await getAdminRequestContext(request);
  if (!viewer || !isCrmOwnerRole(viewer.role)) return NextResponse.json({ error: 'Administrator access required.' }, { status: 401, headers: CRM_PRIVATE_HEADERS });
  const db = getSupabaseAdmin();
  const { data, error } = await db.from('site_settings').select('key,json_value').or(`key.eq.${CAMPAIGN_CONTROL_KEY},key.like.machine_campaign_facebook_%`).limit(500);
  if (error) return NextResponse.json({ error: 'Campaign status unavailable.' }, { status: 503, headers: CRM_PRIVATE_HEADERS });
  const byKey = new Map((data || []).map(row => [row.key, row.json_value]));
  const exportContent = request.nextUrl.searchParams.get('export') === 'content';
  const previewSlug = request.nextUrl.searchParams.get('preview');
  if (previewSlug) {
    const article = MACHINE_CAMPAIGN.find(item => item.slug === previewSlug);
    return NextResponse.json(article ? { article, promotions: campaignPromotion(article) } : { error: 'Article not found.' }, { status: article ? 200 : 404, headers: CRM_PRIVATE_HEADERS });
  }
  return NextResponse.json({
    campaignId: MACHINE_CAMPAIGN_ID, timezone: 'Asia/Kolkata', total: MACHINE_CAMPAIGN.length,
    control: byKey.get(CAMPAIGN_CONTROL_KEY) || { facebookEnabled: false },
    channels: { website: 'scheduled', facebook: byKey.get(CAMPAIGN_CONTROL_KEY)?.facebookEnabled ? 'worker_enabled' : 'disabled', googleBusiness: 'access_required', pinterest: 'access_required', medium: 'manual_import_required', linkedin: 'access_required', blogger: 'access_required' },
    articles: MACHINE_CAMPAIGN.map(article => ({ sequence: article.sequence, title: article.title, slug: article.slug, publishAt: article.publishAt, websiteStatus: Date.parse(article.publishAt) <= Date.now() ? 'released' : 'scheduled', facebook: byKey.get(campaignReceiptKey(article.slug)) || { status: 'queued' }, ...(exportContent ? { body: article.body, promotions: campaignPromotion(article) } : {}) })),
  }, { headers: CRM_PRIVATE_HEADERS });
}
