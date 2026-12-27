export type LiveResult<T> = {
  status: 'connected' | 'not-configured' | 'error';
  checkedAt: string;
  data: T | null;
  message: string;
};
export type LiveAds = {
  provider: 'google' | 'meta'; account: string; name: string; currency: string;
  since: string; until: string; timezone: string;
  spend: number; impressions: number; clicks: number; conversions: number;
  reach: number | null; reachNote: string;
  availableFunds: number | null; fundsNote: string;
  balanceDue: number | null; capRemaining: number | null;
};
export type LiveSearch = {
  property: string; since: string; until: string; clicks: number; impressions: number;
  ctr: number; position: number | null;
  queries: Array<{ query: string; clicks: number; impressions: number; position: number }>;
  queryMessage: string;
};
export type LivePageSpeed = { url: string; performance: number | null; seo: number | null; accessibility: number | null; lcp: string; cls: string; measuredAt: string };
export type LiveGeo = { url: string; checks: Array<{ label: string; ok: boolean }>; note: string };
export type LiveGrowth = {
  google: LiveResult<LiveAds>; meta: LiveResult<LiveAds>; search: LiveResult<LiveSearch>;
  pagespeed: LiveResult<LivePageSpeed>; geo: LiveResult<LiveGeo>;
};
