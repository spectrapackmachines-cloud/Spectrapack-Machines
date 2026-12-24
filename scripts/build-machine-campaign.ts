import fs from 'node:fs';
import path from 'node:path';
import { PRODUCTS } from '../src/lib/products';
import catalogSnapshot from '../content/machine-campaign/catalog-snapshot.json';

// Source articles are reviewed Markdown, not generated city/model permutations.
// Running this command reproduces the immutable publication calendar and exports.
const root = process.cwd();
const directory = path.join(root, 'content/machine-campaign');
const sources = fs.readdirSync(directory).filter(file => file.endsWith('.md')).sort();
const bySource = sources.map(file => fs.readFileSync(path.join(directory, file), 'utf8')
  .replace(/\r\n?/g, '\n')
  .split(/^# /m).slice(1).map(section => {
    const [title, productLine, ...lines] = section.trim().split('\n');
    const productSlug = productLine.replace(/^Product: /, '').trim();
    const product = [...PRODUCTS, ...catalogSnapshot].find(item => item.slug === productSlug);
    if (!product) throw new Error(`Unknown product in ${title}: ${productSlug}`);
    const draft = lines.join('\n').trim();
    const firstParagraph = draft.split('\n\n')[0];
    const firstSentence = firstParagraph.match(/^.*?[.!?](?:\s|$)/)?.[0]?.trim() || firstParagraph;
    const excerpt = firstSentence.length <= 200 ? firstSentence : title + ': practical checks, trial records and application questions for packaging teams.';
    const body = `${draft}\n\n## Discuss this application\n\nReview the [${product.title}](/products/${product.slug}) and send your actual product, packaging material and production requirement for [application consultation](/services/consultation). Spectra Pack Machines manufactures web sealers and L-sealers in Vasai and supplies other listed packaging equipment; the written offer confirms the selected machine, trial and support scope.`;
    return { title: title.trim(), slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), excerpt, body, productSlug, image: product.image, imageAlt: product.imageAlt || product.title };
  }));
const groups = bySource.flatMap(articles => articles.length === 20 ? [articles.slice(0, 10), articles.slice(10)] : [articles]);
// Fresh campaign illustrations replace catalog photos in every scheduled article
// and the social previews derived from that article.
const campaignImages = [
  ['bottle-bundles', 'Bottle bundle wrapping'], ['carton-web-sealers', 'Carton shrink wrapping'],
  ['shrink-tunnels', 'Shrink tunnel setup'], ['l-sealers', 'L-sealer applications'],
  ['band-sealers', 'Pouch sealing checks'], ['vertical-sealing', 'Vertical pouch sealing'],
  ['compact-sealers', 'Compact sealing machines'], ['tube-sealing', 'Tube sealing trials'],
  ['vacuum-packaging', 'Vacuum packaging checks'], ['filling-lines', 'Filling line planning'],
  ['belt-conveyors', 'Belt conveyor planning'], ['slat-conveyors', 'Bottle conveyor layout'],
  ['roller-conveyors', 'Roller conveyor choices'], ['pallet-wrapping', 'Pallet wrapping trials'],
  ['machine-buying', 'Packaging machine buying'], ['installation', 'Installation readiness'],
  ['production-quality', 'Production quality checks'], ['industry-applications', 'Packaging application trials'],
];
const illustratedGroups = groups.map((articles, group) => {
  const [file, subject] = campaignImages[group];
  const image = `/images/campaign/${file}.png`;
  if (!fs.existsSync(path.join(root, 'public', image))) throw new Error(`Missing new campaign illustration: ${image}`);
  return articles.map(article => ({ ...article, image, imageAlt: `${subject} — newly generated application illustration by Spectra Pack Machines; representative equipment, not an actual model photograph.` }));
});
// Alternate specific machine applications with purchasing/production topics.
const rotation = [0, 14, 1, 15, 2, 16, 3, 17, 4, 13, 5, 12, 6, 11, 7, 10, 8, 9];
const articles = Array.from({ length: 10 }, (_, round) => rotation.map(group => illustratedGroups[group]?.[round])).flat();
if (groups.length !== 18 || articles.some(article => !article)) throw new Error('Unexpected editorial rotation');
if (articles.length !== 180) throw new Error(`Expected 180 articles, found ${articles.length}`);
if (new Set(articles.map(article => article.slug)).size !== 180) throw new Error('Duplicate campaign slug');
const records = articles.map((article, index) => {
  const day = Math.floor(index / 2);
  const date = new Date(Date.UTC(2026, 11, 25 + day)).toISOString().slice(0, 10);
  const time = index % 2 ? '16:00:00' : '10:00:00';
  return { ...article, sequence: index + 1, publishAt: new Date(`${date}T${time}+05:30`).toISOString() };
});
fs.mkdirSync(path.join(root, 'src/content'), { recursive: true });
fs.writeFileSync(path.join(root, 'src/content/machine-blog-campaign.json'), JSON.stringify(records, null, 2) + '\n');
const report = path.join(root, 'reports/machine-blog-campaign-20261224');
fs.mkdirSync(report, { recursive: true });
const csv = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
fs.writeFileSync(path.join(report, 'calendar.csv'), [
  ['Sequence', 'Publish time IST', 'Title', 'Canonical URL', 'Product'],
  ...records.map(article => [article.sequence, new Date(article.publishAt).toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }) + ' IST', article.title, `https://spectrapackmachines.com/blog/${article.slug}`, article.productSlug]),
].map(row => row.map(csv).join(',')).join('\n') + '\n');
const counts = records.map(article => article.body.split(/\s+/).length);
console.log(JSON.stringify({ articles: records.length, first: records[0].publishAt, last: records.at(-1)!.publishAt, words: { min: Math.min(...counts), total: counts.reduce((a, b) => a + b, 0) } }));
