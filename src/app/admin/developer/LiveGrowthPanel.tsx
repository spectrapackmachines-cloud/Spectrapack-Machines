'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, CheckCircle2, RefreshCw, Search, Sparkles, XCircle } from 'lucide-react';
import type { LiveAds, LiveGrowth, LiveResult } from '@/lib/growth-live-types';
import styles from './GrowthOverview.module.css';

const count = (value: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 }).format(value);
const money = (value: number | null, currency: string) => value === null ? 'Unavailable' : new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(value);
const date = (value: string) => new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

function Connection({ result }: { result?: LiveResult<unknown> }) {
  return <span data-good={result?.status === 'connected'}>{!result ? 'Connecting' : result.status === 'connected' ? 'API connected' : result.status === 'not-configured' ? 'Setup needed' : 'Needs attention'}</span>;
}

function AdCard({ provider, result }: { provider: 'google' | 'meta'; result?: LiveResult<LiveAds> }) {
  const data = result?.data, name = provider === 'google' ? 'Google Ads' : 'Meta Ads';
  return <article className={styles.ad}>
    <div className={styles.title}><h3>{name}</h3><Connection result={result} /></div>
    {!result && <p className={styles.caption} role="status">Reading account performance…</p>}
    {result?.message && <p className={styles.alert}>{result.message}</p>}
    {data && <>
      <p className={styles.caption}>{data.name} · {data.account}<br />{data.since} – {data.until} · {data.timezone}</p>
      <div className={styles.stats}>
        <div><strong>{money(data.spend, data.currency)}</strong><span>Ad spend</span></div>
        <div><strong>{data.reach === null ? 'Unavailable' : count(data.reach)}</strong><span>People reached</span></div>
        <div><strong>{count(data.impressions)}</strong><span>Impressions</span></div>
        <div><strong>{count(data.clicks)}</strong><span>Clicks</span></div>
        <div><strong>{count(data.conversions)}</strong><span>{provider === 'meta' ? 'Platform leads' : 'Platform conversions'}</span></div>
      </div>
      <p className={styles.caption}>{data.reachNote}</p>
      <div className={styles.billing}>
        <span>Available prepaid funds <b>{money(data.availableFunds, data.currency)}</b></span>
        {provider === 'meta' && <><span>Bill due <b>{money(data.balanceDue, data.currency)}</b></span><span>Spending-cap remaining <b>{money(data.capRemaining, data.currency)}</b></span></>}
        <small>{data.fundsNote}</small>
      </div>
      <p className={styles.caption}>Fetched {date(result!.checkedAt)}. Provider reporting can be delayed; current-day figures can change.</p>
    </>}
    <a className={styles.external} href={provider === 'google' ? 'https://ads.google.com/aw/billing/summary' : 'https://business.facebook.com/billing_hub'} target="_blank" rel="noreferrer">Open billing <ArrowUpRight size={16} /></a>
  </article>;
}

export default function LiveGrowthPanel() {
  const [data, setData] = useState<LiveGrowth | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (pending.current || document.visibilityState !== 'visible' || !navigator.onLine || window.SpectraCRM?.state.foreground === false) return;
    const controller = new AbortController(); pending.current = controller; setBusy(true);
    const timer = window.setTimeout(() => controller.abort(), 65000);
    try {
      const response = await fetch('/api/admin/developer/live', { cache: 'no-store', credentials: 'same-origin', signal: controller.signal });
      if (response.status === 423 || response.status === 403 || response.status === 401) { window.location.reload(); return; }
      const result = await response.json();
      if (!response.ok || !result.google || !result.meta || !result.search || !result.pagespeed || !result.geo) throw new Error(result.error || 'Live reports are unavailable.');
      setData(result); setError('');
    } catch (error) {
      if (pending.current === controller) setError(error instanceof Error && error.name !== 'AbortError' ? error.message : 'Live refresh timed out. Retry; the last successful report stays visible.');
    } finally { window.clearTimeout(timer); if (pending.current === controller) { pending.current = null; setBusy(false); } }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60000);
    const visibility = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', visibility); window.addEventListener('online', visibility); window.addEventListener('spectra-native-state', visibility);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', visibility); window.removeEventListener('online', visibility); window.removeEventListener('spectra-native-state', visibility); const controller = pending.current; pending.current = null; controller?.abort(); };
  }, [refresh]);
  const search = data?.search.data, speed = data?.pagespeed.data, geo = data?.geo.data;
  return <section className={`${styles.overview} ${styles.live}`} aria-labelledby="live-growth-title">
    <header className={styles.header}><div><span className={styles.eyebrow}>DEVELOPER · LIVE CONNECTIONS</span><h2 id="live-growth-title">Ads, SEO & GEO</h2><p>Automatic refresh every minute while this screen is open.</p></div><button disabled={busy} onClick={() => void refresh()}><RefreshCw size={16} className={busy ? styles.spin : ''} />{busy ? 'Updating…' : 'Refresh'}</button></header>
    <p className={styles.caption}>Ads cache: 1 minute · Search/GEO: 15 minutes · PageSpeed: 6 hours. API timestamps show when data was fetched.</p>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <div className={styles.ads}><AdCard provider="google" result={data?.google} /><AdCard provider="meta" result={data?.meta} /></div>
    <div className={styles.discovery}>
      <article><header><Search size={22} /><div><h3>Google Search Console</h3><p>Free search performance API</p></div></header><div className={styles.title}><Connection result={data?.search} /></div>
        {data?.search.message && <p className={styles.alert}>{data.search.message}</p>}
        {search && <><div className={styles.stats}><div><strong>{count(search.clicks)}</strong><span>Search clicks</span></div><div><strong>{count(search.impressions)}</strong><span>Search impressions</span></div><div><strong>{(search.ctr * 100).toFixed(2)}%</strong><span>CTR</span></div><div><strong>{search.position?.toFixed(1) ?? 'Unavailable'}</strong><span>Average position</span></div></div><p className={styles.caption}>{search.property} · {search.since} – {search.until} (Pacific time). Fetched {date(data!.search.checkedAt)}.</p><div className={styles.platforms}>{search.queries.map(query => <div key={query.query}><strong>{query.query}</strong><span>{count(query.impressions)} impressions</span><b>{count(query.clicks)} clicks</b></div>)}</div><p className={styles.caption}>{search.queryMessage}</p></>}
        <a className={styles.external} href="https://search.google.com/search-console" target="_blank" rel="noreferrer">Search Console <ArrowUpRight size={16} /></a>
      </article>
      <article><header><Sparkles size={22} /><div><h3>GEO readiness</h3><p>Live public-site checks · no paid AI calls</p></div></header><div className={styles.title}><Connection result={data?.geo} /></div>
        {data?.geo.message && <p className={styles.alert}>{data.geo.message}</p>}
        {geo && <><ul className={styles.checks}>{geo.checks.map(check => <li key={check.label}>{check.ok ? <CheckCircle2 size={17} /> : <XCircle size={17} />}<span className={styles.checkLabel}>{check.label}</span><b>{check.ok ? 'Passed' : 'Review'}</b></li>)}</ul><p className={styles.caption}>{geo.note}</p><p className={styles.caption}>Checked {date(data!.geo.checkedAt)}.</p></>}
        <a className={styles.external} href="https://www.bing.com/webmasters/" target="_blank" rel="noreferrer">Bing AI Performance <ArrowUpRight size={16} /></a>
      </article>
      <article><header><ActivityIcon /><div><h3>Mobile site health</h3><p>Google PageSpeed Insights API</p></div></header><div className={styles.title}><Connection result={data?.pagespeed} /></div>
        {data?.pagespeed.message && <p className={styles.alert}>{data.pagespeed.message}</p>}
        {speed && <><div className={styles.stats}><div><strong>{speed.performance ?? '—'}</strong><span>Performance / 100</span></div><div><strong>{speed.seo ?? '—'}</strong><span>SEO / 100</span></div><div><strong>{speed.accessibility ?? '—'}</strong><span>Accessibility / 100</span></div></div><p className={styles.caption}>LCP: {speed.lcp} · CLS: {speed.cls}<br />Mobile lab audit measured {date(speed.measuredAt)}. Lab scores are not search rankings.</p></>}
      </article>
    </div>
  </section>;
}
function ActivityIcon() { return <RefreshCw size={22} aria-hidden="true" />; }
