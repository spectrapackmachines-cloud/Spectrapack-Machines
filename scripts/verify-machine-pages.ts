import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { machinePurchaseDetails } from '../src/lib/machine-purchase-details';
import { machinePriceGuidance, machinePriceOffers, formatMachinePrice } from '../src/lib/machine-price-guidance';

const base = process.env.MACHINE_VERIFY_URL || 'http://localhost:3018';
const canonicalBase = 'https://spectrapackmachines.com';
const results: { slug: string; status: number; descriptionLength: number }[] = [];
const escape = (value: string) => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' }[character]!));
const request = (path: string) => fetch(base + path, { signal: AbortSignal.timeout(45000) });

async function main() {
  const inventory = await request('/api/products'); assert.equal(inventory.status, 200);
  const products: { slug: string; title: string }[] = await inventory.json();
  assert.equal(products.length, 33);
  for (const product of products) {
    const response = await request('/products/' + product.slug);
    assert.equal(response.status, 200, product.slug);
    const html = await response.text();
    assert.equal((html.match(/<h1\b/g) || []).length, 1, product.slug + ': one main heading');
    assert(html.includes('rel="canonical" href="' + canonicalBase + '/products/' + product.slug + '"'), product.slug + ': canonical');
    const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] || '';
    const decodedDescription = description.replace(/&(?:amp|quot|#x27|lt|gt);/g, 'x');
    assert(decodedDescription.length > 80 && decodedDescription.length <= 160, product.slug + ': useful meta description');
    assert(!/<meta name="robots" content="[^"]*noindex/.test(html), product.slug + ': indexable');
    for (const id of ['technical-specifications', 'machine-requirements', 'machine-buying-guide', 'product-enquiry']) {
      assert(html.includes('href="#' + id + '"') && html.includes('id="' + id + '"'), product.slug + ': working ' + id + ' anchor');
    }
    const details = machinePurchaseDetails(product.slug); assert(details);
    assert(html.includes(escape(details.overview)), product.slug + ': original model description is server-rendered');
    for (const requirement of details.requirements) assert(html.includes(escape(requirement)), product.slug + ': visible requirements');
    for (const factor of details.priceFactors) assert(html.includes(escape(factor)), product.slug + ': visible quotation factors');
    const structured = Array.from(html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)).flatMap(match => {
      const data = JSON.parse(match[1]); return Array.isArray(data) ? data : [data];
    });
    const entity = structured.find(item => item['@type'] === 'Product');
    assert(entity && entity.name === product.title);
    assert.equal(entity.url, canonicalBase + '/products/' + product.slug);
    const pricing = machinePriceGuidance(product.slug);
    assert.deepEqual(entity.offers, machinePriceOffers(pricing, canonicalBase + '/products/' + product.slug));
    if (pricing) for (const item of pricing.items) assert(html.includes(escape(formatMachinePrice(item.amount))), product.slug + ': published price is visible');
    const technicalText = html.split('id="technical-specifications"')[1]?.split('</section>')[0] || '';
    assert(!/\bkV\b/.test(technicalText), product.slug + ': no guessed electrical ratings');
    if (/band.*seal/i.test(product.title)) assert(!/\b100\s*m\/min/i.test(technicalText));
    results.push({ slug: product.slug, status: response.status, descriptionLength: decodedDescription.length });
  }
  const sitemapResponse = await request('/sitemap.xml'); assert.equal(sitemapResponse.status, 200);
  const sitemap = await sitemapResponse.text();
  for (const product of products) {
    const entry = sitemap.split('<url>').find(value => value.includes('<loc>' + canonicalBase + '/products/' + product.slug + '</loc>'));
    assert(entry?.includes('<lastmod>2026-12-11'), product.slug + ': sitemap reflects product-guidance update');
  }
  const health = await request('/api/health'); assert.equal(health.status, 200);
  writeFileSync(process.env.MACHINE_VERIFY_REPORT || '.tmp/machine-page-validation.json', JSON.stringify({ base, checkedAt: new Date().toISOString(), pages: results, passed: true }, null, 2));
  console.log('Passed: all 33 rendered product pages, descriptions, requirements, quotation factors, canonical URLs, metadata, schema, anchors, uncertain-unit display and sitemap dates.');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
