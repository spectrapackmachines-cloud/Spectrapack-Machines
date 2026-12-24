import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MACHINE_CAMPAIGN, campaignPromotion, getDueCampaignBlog, listDueCampaignBlogs } from '../src/lib/machine-blog-campaign';
import { EDITORIAL_GUIDES, mergePublicBlogs } from '../src/lib/editorial-guides';

const articles = MACHINE_CAMPAIGN;
assert.equal(articles.length, 180);
assert.equal(new Set(articles.map(article => article.slug)).size, 180);
assert.equal(new Set(articles.map(article => article.title)).size, 180);
const counts = new Map<string, number>();
for (let index = 0; index < articles.length; index++) {
  const article = articles[index];
  assert.ok(article.image.startsWith('/images/campaign/'), 'Campaign uses only the newly generated image set');
  assert.ok(article.imageAlt.includes('application illustration'));
  assert.equal(article.sequence, index + 1);
  assert.match(article.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.ok(article.slug.length < 120);
  assert.ok(!EDITORIAL_GUIDES.some(guide => guide.slug === article.slug), `Existing guide collision: ${article.slug}`);
  assert.ok(article.body.split(/\s+/).length >= 220, article.slug);
  assert.ok(article.excerpt.length <= 220);
  assert.ok(!/\bTODO\b|\[insert|lorem ipsum|we guarantee/i.test(article.body));
  const local = new Date(article.publishAt).toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' });
  counts.set(local.slice(0, 10), (counts.get(local.slice(0, 10)) || 0) + 1);
  assert.ok(['10:00:00', '16:00:00'].includes(local.slice(11)), local);
  const timestamp = Date.parse(article.publishAt);
  assert.equal(listDueCampaignBlogs(timestamp - 1).length, index);
  assert.equal(getDueCampaignBlog(article.slug, timestamp - 1), null);
  assert.equal(listDueCampaignBlogs(timestamp).length, index + 1);
  assert.equal(getDueCampaignBlog(article.slug, timestamp)?.slug, article.slug);
  const promotion = campaignPromotion(article);
  assert.equal(promotion.medium.canonicalUrl, promotion.canonical);
  assert.ok(promotion.medium.content.includes(article.body.split('\n\n')[0]));
  assert.ok(!/\]\(\//.test(promotion.medium.content));
  assert.ok(promotion.googleBusiness.summary.length < 1500);
  assert.ok(promotion.pinterest.title.length <= 100);
  assert.ok(promotion.pinterest.description.length <= 500);
  if (article.image.startsWith('/')) assert.ok(fs.existsSync(path.join('public', article.image)), `Missing image ${article.image}`);
}
assert.equal(counts.size, 90);
assert.deepEqual(Array.from(counts.values()), Array(90).fill(2));
assert.equal(Array.from(counts.keys())[0], '2026-12-25');
assert.equal(Array.from(counts.keys()).at(-1), '2027-03-24');
const sample = listDueCampaignBlogs(Infinity)[0];
assert.equal(mergePublicBlogs([sample, { ...sample, title: 'CMS override' }]).find(blog => blog.slug === sample.slug)?.title, 'CMS override');
// Compare unique article prose, excluding the shared company/application footer.
const shingles = (body: string) => {
  const words = body.split('## Discuss this application')[0].toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  return new Set(words.slice(0, -4).map((_, index) => words.slice(index, index + 5).join(' ')));
};
let closest = { similarity: 0, pair: [] as string[] };
const sets = articles.map(article => shingles(article.body));
for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) {
  const overlap = Array.from(sets[i]).filter(value => sets[j].has(value)).length;
  const similarity = overlap / (sets[i].size + sets[j].size - overlap);
  if (similarity > closest.similarity) closest = { similarity, pair: [articles[i].slug, articles[j].slug] };
}
assert.ok(closest.similarity < 0.25, JSON.stringify(closest));
console.log(JSON.stringify({ articles: articles.length, days: counts.size, schedule: '25 Dec 2026–24 Mar 2027; 10:00 and 16:00 IST', boundaryChecks: 720, maximumProseSimilarity: closest }, null, 2));
