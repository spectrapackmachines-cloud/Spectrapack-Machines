import 'server-only';
import { unstable_cache } from 'next/cache';
import { googleAccessToken, googleHeaders, integrationConnections, providerJson } from './ad-connectors';
import { getSiteOrigin } from './runtime-config';
import { hasOrganizationSchema } from './developer-growth-policy';
import { currencyDivisor, googleReach, optionalMetric, reportPeriod, requiredMetric } from './growth-live-policy';
import type { LiveAds, LiveGeo, LiveGrowth, LivePageSpeed, LiveResult, LiveSearch } from './growth-live-types';

const now = () => new Date().toISOString();
const connected = <T,>(data: T): LiveResult<T> => ({ status: 'connected', checkedAt: now(), data, message: '' });
const unavailable = <T,>(message: string, status: 'error' | 'not-configured' = 'error'): LiveResult<T> => ({ status, checkedAt: now(), data: null, message });

async function googleReport(): Promise<LiveResult<LiveAds>> {
  if (!integrationConnections().find(item => item.name === 'google')?.configured) return unavailable('Connect Google Ads credentials in server settings.', 'not-configured');
  try {
    const account = process.env.GOOGLE_ADS_CUSTOMER_ID!.replace(/-/g, '');
    const version = process.env.GOOGLE_ADS_API_VERSION || 'v26';
    if (!/^\d{10}$/.test(account) || !/^v\d+$/.test(version)) throw new Error('Invalid account.');
    const headers = googleHeaders(await googleAccessToken());
    const query = async (query: string) => {
      const result = await providerJson(`https://googleads.googleapis.com/${version}/customers/${account}/googleAds:searchStream`, { method: 'POST', headers, body: JSON.stringify({ query }) });
      if (!Array.isArray(result)) throw new Error('Invalid report.');
      return result.flatMap(part => part.results || []);
    };
    const customer = (await query('SELECT customer.descriptive_name, customer.currency_code, customer.time_zone FROM customer LIMIT 1'))[0]?.customer;
    if (!customer || !/^[A-Z]{3}$/.test(customer.currencyCode)) throw new Error('Missing account currency.');
    const timezone = customer.timeZone || 'Asia/Kolkata';
    const { since, until } = reportPeriod(timezone);
    const where = `WHERE segments.date BETWEEN '${since}' AND '${until}'`;
    const [performance, audience] = await Promise.all([
      query(`SELECT metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions FROM customer ${where}`),
      query(`SELECT metrics.unique_users, metrics.unique_users_info FROM customer ${where}`).catch(() => null),
    ]);
    const metrics = performance[0]?.metrics;
    const reach = audience ? googleReach(audience[0]?.metrics || {}) : { reach: null, reachNote: 'Reach is unavailable for this account or API version. Impressions are shown separately.' };
    return connected({ provider: 'google', account, name: customer.descriptiveName || account, currency: customer.currencyCode, since, until, timezone,
      spend: metrics ? requiredMetric(metrics.costMicros) / 1e6 : 0, impressions: metrics ? requiredMetric(metrics.impressions) : 0,
      clicks: metrics ? requiredMetric(metrics.clicks) : 0, conversions: metrics ? requiredMetric(metrics.conversions) : 0,
      ...reach, availableFunds: null, balanceDue: null, capRemaining: null,
      fundsNote: 'Google Ads API does not expose the prepaid wallet balance. Use the billing page or a recorded billing snapshot below.' });
  } catch { return unavailable('Google Ads could not be read. Check OAuth access, the Cloud project API access and account permissions.'); }
}

async function metaReport(): Promise<LiveResult<LiveAds>> {
  if (!integrationConnections().find(item => item.name === 'meta')?.configured) return unavailable('Connect Meta Marketing API credentials in server settings.', 'not-configured');
  try {
    const account = process.env.META_AD_ACCOUNT_ID!.replace(/^act_/, ''), version = process.env.META_GRAPH_VERSION!;
    if (!/^\d+$/.test(account) || !/^v\d+\.0$/.test(version)) throw new Error('Invalid account.');
    const headers = { Authorization: `Bearer ${process.env.META_ADS_ACCESS_TOKEN}` };
    const base = `https://graph.facebook.com/${version}/act_${account}`;
    const customer = await providerJson(`${base}?fields=name,currency,timezone_name`, { headers });
    const divisor = currencyDivisor(customer.currency), timezone = customer.timezone_name || 'Asia/Kolkata';
    const { since, until } = reportPeriod(timezone);
    const params = new URLSearchParams({ fields: 'spend,impressions,clicks,reach,actions', level: 'account', time_range: JSON.stringify({ since, until }), use_unified_attribution_setting: 'true' });
    const [insights, billing] = await Promise.all([
      providerJson(`${base}/insights?${params}`, { headers }),
      providerJson(`${base}?fields=balance,spend_cap,amount_spent,is_prepay_account`, { headers }).catch(() => null),
    ]);
    if (!Array.isArray(insights.data) || insights.data.length > 1 || insights.paging?.next) throw new Error('Incomplete account report.');
    const row = insights.data[0];
    const minor = (value: unknown) => { const amount = optionalMetric(value); return amount === null ? null : amount / divisor; };
    const balance = minor(billing?.balance), cap = minor(billing?.spend_cap), spent = minor(billing?.amount_spent);
    // balance is an amount due; it is never a prepaid wallet balance, even on prepay accounts.
    return connected({ provider: 'meta', account, name: customer.name || account, currency: customer.currency, timezone, since, until,
      spend: row ? requiredMetric(row.spend) : 0, impressions: row ? requiredMetric(row.impressions) : 0, clicks: row ? requiredMetric(row.clicks) : 0,
      conversions: row ? optionalMetric(row.actions?.find((item: { action_type: string }) => item.action_type === 'lead')?.value) ?? 0 : 0,
      reach: row ? optionalMetric(row.reach) : 0, reachNote: 'Account-level reach, deduplicated by Meta for the full date range. Estimated by Meta.',
      availableFunds: null, balanceDue: balance, capRemaining: cap !== null && cap > 0 && spent !== null ? Math.max(0, cap - spent) : null,
      fundsNote: billing ? 'Meta reports bill due and spending-cap remaining. Available prepaid funds are not exposed by this integration; record them from billing below.' : 'Billing permissions are unavailable. Performance remains connected; check account billing access.' });
  } catch { return unavailable('Meta could not be read. Check token expiry, ads_read permission and ad account access.'); }
}

async function searchReport(): Promise<LiveResult<LiveSearch>> {
  const clientId = process.env.SEARCH_CONSOLE_CLIENT_ID || process.env.GOOGLE_ADS_CLIENT_ID;
  const clientSecret = process.env.SEARCH_CONSOLE_CLIENT_SECRET || process.env.GOOGLE_ADS_CLIENT_SECRET;
  const refreshToken = process.env.SEARCH_CONSOLE_REFRESH_TOKEN || process.env.GOOGLE_ADS_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) return unavailable('Connect Google Search Console with the webmasters.readonly OAuth scope.', 'not-configured');
  try {
    const token = await providerJson('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken }) });
    if (typeof token.access_token !== 'string') throw new Error('Missing token.');
    const property = process.env.SEARCH_CONSOLE_SITE_URL || getSiteOrigin().replace(/\/$/, '') + '/';
    const { since, until } = reportPeriod('America/Los_Angeles');
    const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`;
    const query = (dimensions: string[]) => providerJson(endpoint, { method: 'POST', headers: { Authorization: `Bearer ${token.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ startDate: since, endDate: until, type: 'web', dataState: 'all', aggregationType: 'byProperty', dimensions, rowLimit: dimensions.length ? 10 : 1 }) });
    const [totals, queries] = await Promise.all([query([]), query(['query']).catch(() => null)]);
    if (totals.rows !== undefined && !Array.isArray(totals.rows)) throw new Error('Invalid search report.');
    const row = totals.rows?.[0];
    return connected({ property, since, until, clicks: row ? requiredMetric(row.clicks) : 0, impressions: row ? requiredMetric(row.impressions) : 0,
      ctr: row ? requiredMetric(row.ctr) : 0, position: row ? optionalMetric(row.position) : null,
      queries: (queries?.rows || []).map((item: { keys: string[]; clicks: number; impressions: number; position: number }) => ({ query: String(item.keys?.[0] || '').slice(0, 300), clicks: requiredMetric(item.clicks), impressions: requiredMetric(item.impressions), position: requiredMetric(item.position) })),
      queryMessage: queries ? 'Top queries omit anonymised searches; totals come from the property report. Recent data is provisional and can change.' : 'Top queries are unavailable. Property totals are shown. Recent data is provisional.' });
  } catch { return unavailable('Search Console needs a verified property and OAuth scope https://www.googleapis.com/auth/webmasters.readonly. Configure SEARCH_CONSOLE_REFRESH_TOKEN; Ads-only authorization cannot read SEO reports.'); }
}

async function pageSpeed(): Promise<LiveResult<LivePageSpeed>> {
  try {
    const url = getSiteOrigin().replace(/\/$/, '') + '/';
    const params = new URLSearchParams({ url, strategy: 'mobile' });
    for (const category of ['performance', 'seo', 'accessibility']) params.append('category', category);
    if (process.env.PAGESPEED_API_KEY) params.set('key', process.env.PAGESPEED_API_KEY);
    const response = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params}`, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(25000) });
    if (!response.ok) throw new Error('PageSpeed unavailable.');
    const result = await response.json(), lighthouse = result.lighthouseResult;
    if (!lighthouse?.categories) throw new Error('Missing Lighthouse result.');
    const score = (name: string) => { const value = optionalMetric(lighthouse.categories[name]?.score); return value === null ? null : Math.round(value * 100); };
    return connected({ url, performance: score('performance'), seo: score('seo'), accessibility: score('accessibility'), lcp: lighthouse.audits?.['largest-contentful-paint']?.displayValue || 'Unavailable', cls: lighthouse.audits?.['cumulative-layout-shift']?.displayValue || 'Unavailable', measuredAt: lighthouse.fetchTime || now() });
  } catch { return unavailable('PageSpeed mobile audit is unavailable or the free quota is busy. A free PAGESPEED_API_KEY can provide a dedicated quota.'); }
}

async function geoReadiness(): Promise<LiveResult<LiveGeo>> {
  try {
    const url = getSiteOrigin().replace(/\/$/, '');
    const pages = await Promise.all(['/', '/robots.txt', '/llms.txt', '/sitemap.xml'].map(async path => {
      const response = await fetch(url + path, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) });
      if (Number(response.headers.get('content-length')) > 2000000) throw new Error('Page too large.');
      return { ok: response.ok, text: response.ok ? (await response.text()).slice(0, 2000000) : '' };
    }));
    return connected({ url, checks: [
      { label: 'Public homepage reachable', ok: pages[0].ok },
      { label: 'Organization structured data', ok: pages[0].ok && hasOrganizationSchema(pages[0].text) },
      { label: 'Crawler policy published', ok: pages[1].ok && /user-agent:/i.test(pages[1].text) },
      { label: 'AI page map published', ok: pages[2].ok && /spectra/i.test(pages[2].text) },
      { label: 'Search sitemap published', ok: pages[3].ok && /<(?:urlset|sitemapindex)\b/i.test(pages[3].text) },
    ], note: 'Live technical readiness check using public site endpoints. This measures discoverability signals, not AI citations or rankings. AI referral traffic and the historical audit are shown below.' });
  } catch { return unavailable('Public GEO readiness checks could not finish. Retry when the site is reachable.'); }
}

// Provider results are cached separately to respect free quotas. No user credentials are returned.
const cachedGoogle = unstable_cache(googleReport, ['growth-google-live-v1'], { revalidate: 60 });
const cachedMeta = unstable_cache(metaReport, ['growth-meta-live-v1'], { revalidate: 60 });
const cachedSearch = unstable_cache(searchReport, ['growth-search-live-v1'], { revalidate: 900 });
const cachedSpeed = unstable_cache(pageSpeed, ['growth-pagespeed-live-v1'], { revalidate: 21600 });
const cachedGeo = unstable_cache(geoReadiness, ['growth-geo-live-v1'], { revalidate: 900 });
export async function getLiveGrowth(): Promise<LiveGrowth> {
  const [google, meta, search, pagespeed, geo] = await Promise.all([cachedGoogle(), cachedMeta(), cachedSearch(), cachedSpeed(), cachedGeo()]);
  return { google, meta, search, pagespeed, geo };
}
