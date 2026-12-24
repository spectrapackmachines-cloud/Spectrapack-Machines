'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import styles from './page.module.css';

type Article = { sequence: number; title: string; slug: string; publishAt: string; websiteStatus: string; facebook: { status: string }; googleBusiness: { status: string; scheduledTime?: string; googleLabel?: string } };
type Calendar = { total: number; channels: Record<string, string>; googleBusiness: { queued: number; scheduled: number; pendingReview: number }; articles: Article[] };
const date = (value: string) => new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
export default function BlogCampaignPage() {
  const [calendar, setCalendar] = useState<Calendar | null>(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<{ title: string; body: string; image: string; imageAlt: string } | null>(null);
  const [opening, setOpening] = useState('');
  useEffect(() => {
    fetch('/api/admin/blog-campaign', { cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error('Campaign access is available to administrators and developers.');
      setCalendar(await response.json());
    }).catch(problem => setError(problem.message));
  }, []);
  async function openPreview(slug: string) {
    setOpening(slug); setError('');
    try {
      const response = await fetch(`/api/admin/blog-campaign?preview=${encodeURIComponent(slug)}`, { cache: 'no-store' });
      if (!response.ok) throw new Error('Article preview unavailable. Please try again.');
      const result = await response.json(); setPreview(result.article);
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'Preview unavailable.'); }
    finally { setOpening(''); }
  }
  return <div className={styles.page}>
    <Link href="/admin/blogs">← Blog posts</Link>
    <h1>90-day machine blog calendar</h1>
    <p>25 December 2026–24 March 2027 · Two articles daily at 10 AM and 4 PM IST.</p>
    {error ? <p role="alert">{error}</p> : null}
    {!calendar && !error ? <p>Loading calendar…</p> : null}
    {calendar ? <>
      <div className={styles.summary}>
        <p><strong>{calendar.total}</strong> articles written · <strong>{calendar.articles.filter(article => article.websiteStatus === 'scheduled').length}</strong> upcoming</p>
        <p>Website: automatic release at the scheduled time.</p>
        <p>Facebook: {calendar.channels.facebook === 'worker_enabled' ? 'automatic publishing worker enabled; delivery receipts appear below.' : 'automation activation pending.'}</p>
        <p>Google Business: {calendar.googleBusiness.queued} of {calendar.total} posts saved to Google’s schedule at 10:30 AM and 4:30 PM IST. {calendar.googleBusiness.pendingReview ? `${calendar.googleBusiness.pendingReview} awaiting Google review.` : ''}</p>
        <p>Pinterest, LinkedIn and Blogger: account connection required. Medium: import copy prepared; automatic publishing unavailable.</p>
        <a href="/api/admin/blog-campaign?export=content" download="spectra-90-day-blog-campaign.json">Download all articles and channel copy</a>
      </div>
      {preview ? <section className={styles.preview} aria-label="Article preview">
        <button className="btn btn-secondary btn-sm" onClick={() => setPreview(null)}>Close preview</button>
        <h2>{preview.title}</h2>
        <Image src={preview.image} alt={preview.imageAlt} width={1448} height={1086} sizes="(max-width: 760px) 100vw, 720px" style={{ width: '100%', maxWidth: 720, height: 'auto' }} />
        <div className={styles.prose}>{preview.body}</div>
      </section> : null}
      <div className={styles.tableWrap}><table className={styles.table}>
        <thead><tr><th scope="col">#</th><th scope="col">Release · IST</th><th scope="col">Article</th><th scope="col">Website</th><th scope="col">Facebook</th><th scope="col">Google Business</th><th scope="col">Review</th></tr></thead>
        <tbody>{calendar.articles.map(article => <tr key={article.slug}>
          <td>{article.sequence}</td><td>{date(article.publishAt)}</td>
          <td>{article.websiteStatus === 'released' ? <a href={`/blog/${article.slug}`} target="_blank" rel="noreferrer">{article.title}</a> : article.title}</td>
          <td>{article.websiteStatus}</td><td>{article.facebook.status.replace(/_/g, ' ')}</td>
          <td>{article.googleBusiness.status === 'scheduled_confirmed' ? 'Scheduled' : article.googleBusiness.status === 'scheduled_pending_review' ? 'Scheduled — Google review pending' : 'Not scheduled'}{article.googleBusiness.scheduledTime ? <><br /><small>{date(article.googleBusiness.scheduledTime)}</small></> : null}</td>
          <td><button className="btn btn-secondary btn-sm" onClick={() => void openPreview(article.slug)} disabled={Boolean(opening)}>{opening === article.slug ? 'Opening…' : 'Preview'}</button></td>
        </tr>)}</tbody>
      </table></div>
    </> : null}
  </div>;
}
