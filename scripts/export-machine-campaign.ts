import fs from 'node:fs';
import path from 'node:path';
import { MACHINE_CAMPAIGN, MACHINE_CAMPAIGN_ID, campaignPromotion } from '../src/lib/machine-blog-campaign';

const directory = path.resolve('reports/machine-blog-campaign-20261224');
fs.mkdirSync(path.join(directory, 'medium-import'), { recursive: true });
const rows = MACHINE_CAMPAIGN.map(article => ({ sequence: article.sequence, publishAt: article.publishAt, title: article.title, ...campaignPromotion(article) }));
fs.writeFileSync(path.join(directory, 'channel-copy.json'), JSON.stringify({ campaignId: MACHINE_CAMPAIGN_ID, notice: 'Prepared copy only. Google Business, Pinterest, Medium, LinkedIn and Blogger are NOT scheduled or posted by this export.', articles: rows }, null, 2) + '\n');
for (const article of rows) {
  fs.writeFileSync(path.join(directory, 'medium-import', `${String(article.sequence).padStart(3, '0')}.md`), `<!-- Prepared for import after the original is live. Not submitted or scheduled on Medium. Set the canonical URL in the publisher settings. -->\n<!-- Canonical: ${article.canonical} -->\n<!-- Intended website release: ${article.publishAt} -->\n\n${article.medium.content}\n`);
}
const csv = (value: string) => `"${value.replace(/"/g, '""')}"`;
fs.writeFileSync(path.join(directory, 'pinterest-prepared.csv'), [
  ['Title', 'Description', 'Image URL', 'Destination URL', 'Website release UTC', 'Status'],
  ...rows.map(article => [article.pinterest.title, article.pinterest.description, article.pinterest.image, article.pinterest.link, article.publishAt, 'Prepared; account and board access required']),
].map(row => row.map(csv).join(',')).join('\n') + '\n');
console.log(JSON.stringify({ preparedArticles: rows.length, mediumDrafts: rows.length, pinterestRows: rows.length, scheduledExternalByThisExport: 0 }));
