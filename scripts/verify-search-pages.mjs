import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';

const origin = process.argv[2] || 'http://127.0.0.1:3346';
const official = 'https://spectrapackmachines.com';
const results = [];
async function load(path) {
  const response = await fetch(new URL(path, origin), {signal:AbortSignal.timeout(45000)});
  assert.equal(response.status,200,`${path}: HTTP status`);
  return response;
}
const decode = text => text.replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#x27;|&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const { versionName: androidVersion } = await (await load('/downloads/android-release.json')).json();
const { versionName: windowsVersion } = await (await load('/downloads/desktop-release.json')).json();
assert.equal(androidVersion,'1.6.0');
assert.equal(windowsVersion,'1.4.0');
const catalogue = await (await load('/api/products')).json();
assert.ok(Array.isArray(catalogue) && catalogue.length>0);
const referenceResponse = await load('/llms.txt');
assert.match(referenceResponse.headers.get('content-type'),/^text\/plain/);
const reference = await referenceResponse.text();
assert.match(reference,/established in 2025/i);
assert.ok(reference.includes('dates to 2001'));
assert.ok(reference.includes('Other catalog machine families are offered for supply'));
const modelLinks = [...reference.matchAll(/\]\(https:\/\/spectrapackmachines\.com\/products\/((?!category\/)[^)]+)\)/g)].map(match=>match[1]);
assert.equal(new Set(modelLinks).size,catalogue.length,'Reference covers exactly the published model catalogue');
assert.equal(modelLinks.length,catalogue.length,'No duplicate model references');
for (const product of catalogue) {
  assert.ok(modelLinks.includes(product.slug),`Reference contains ${product.slug}`);
  const path = '/products/'+product.slug;
  const html = await (await load(path)).text();
  const data = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
    .flatMap(match=>{const parsed=JSON.parse(match[1]);return parsed['@graph'] || parsed;});
  const faq = data.find(item=>item['@type']==='FAQPage');
  assert.ok(faq,`${path}: question and answer data`);
  const visible = decode(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' '));
  const name = product.title.replace(/\*\*/g,'').trim();
  const questions = [`What is ${name} used for?`, `Does Spectra Pack Machines manufacture ${name}?`];
  const buyerAnswers = faq.mainEntity.filter(item=>questions.includes(item.name));
  assert.equal(buyerAnswers.length,2,`${path}: application and manufacturing scope answers`);
  for(const answer of buyerAnswers) {
    assert.ok(visible.includes(answer.name),`${path}: question is visible`);
    assert.ok(visible.includes(answer.acceptedAnswer.text),`${path}: answer is visible`);
  }
  assert.ok(html.includes(`rel="canonical" href="${official}${path}"`),`${path}: canonical`);
  assert.equal((html.match(/<h1\b/g)||[]).length,1,`${path}: one main heading`);
  assert.ok(!/<meta\b[^>]*name="robots"[^>]*content="[^"]*noindex/.test(html),`${path}: indexable`);
  results.push({path,status:200,buyerAnswers:buyerAnswers.length,faqCount:faq.mainEntity.length});
  console.log(`PASS ${path}: visible buyer answers, matching schema and canonical.`);
}
const home = await (await load('/')).text();
const description = decode(home.match(/<meta name="description" content="([^"]+)"/)[1]);
assert.ok(description.endsWith('bottle bundles and boxes.'));
assert.ok(!description.includes('\u2026'));
const robots = await (await load('/robots.txt')).text();
for (const agent of ['Googlebot','Bingbot','OAI-SearchBot','PerplexityBot','Claude-SearchBot']) assert.ok(robots.includes(agent));
assert.ok(robots.includes('Disallow: /admin') && robots.includes('Disallow: /api'));
const sitemap = await (await load('/sitemap.xml')).text();
for(const product of catalogue) assert.ok(sitemap.includes(`${official}/products/${product.slug}</loc>`));
const report = {at:new Date().toISOString(),origin,publishedModels:catalogue.length,referenceModelLinks:modelLinks.length,description,androidVersion,windowsVersion,results};
if(process.argv[3]) await writeFile(process.argv[3],JSON.stringify(report,null,2));
console.log(`PASS: ${catalogue.length} published models, visible/schema answers, AI reference, metadata, crawler rules, sitemap and current native releases.`);
