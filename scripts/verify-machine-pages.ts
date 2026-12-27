import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { machinePurchaseDetails } from '../src/lib/machine-purchase-details';
import { machinePriceGuidance, machinePriceOffers, formatMachinePrice } from '../src/lib/machine-price-guidance';
import { machineResources } from '../src/lib/machine-resources';
import { plainProductText } from '../src/lib/machine-product-seo';

const base = process.env.MACHINE_VERIFY_URL || 'http://localhost:3018';
const canonicalBase = 'https://spectrapackmachines.com';
const results: { slug: string; status: number; descriptionLength: number; description: string; resourceUrls: string[]; structuredSpecifications: number }[] = [];
const descriptions = new Set<string>();
const modifiedDates = new Map<string, string>();
const escape = (value: string) => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' }[character]!));
const request = (path: string) => fetch(base + path, { signal: AbortSignal.timeout(45000) });

async function main() {
  const inventory = await request('/api/products'); assert.equal(inventory.status, 200);
  const products: { slug: string; title: string; category: string; specs: Record<string, string> }[] = await inventory.json();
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
    assert(!description.includes('**'), product.slug + ': no raw Markdown in search snippets');
    assert(/[.!?]$/.test(description), product.slug + ': complete snippet sentence');
    assert(!descriptions.has(description), product.slug + ': unique description');
    descriptions.add(description);
    for (const tag of ['property="og:description"', 'name="twitter:description"']) {
      assert(html.includes(tag + ' content="' + description + '"'), product.slug + ': consistent social description');
    }
    assert(html.includes('max-image-preview:large'), product.slug + ': large search image previews allowed');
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
    const page = structured.find(item => item['@type'] === 'WebPage');
    assert.equal(page?.mainEntity?.['@id'], entity['@id'], product.slug + ': page identifies its product');
    assert.equal(page.description, description, product.slug + ': schema matches search description');
    assert(html.includes('dateTime="' + page.dateModified + '"'), product.slug + ': visible update matches schema');
    modifiedDates.set(product.slug, page.dateModified);
    for (const spec of entity.additionalProperty) {
      assert.equal(spec['@type'], 'PropertyValue');
      assert.equal(spec.value, plainProductText(product.specs[spec.name]), product.slug + ': schema uses displayed specifications');
      assert(!/\bconfirm\b/i.test(spec.value), product.slug + ': uncertain ratings excluded from structured specs');
    }
    const resources = machineResources(product);
    assert.deepEqual(page.relatedLink, resources.map(resource => resource.url));
    const referenceSection = html.split('id="packaging-resources"')[1]?.split('</section>')[0] || '';
    assert(resources.length > 0 && referenceSection, product.slug + ': visible reference section');
    for (const resource of resources) {
      assert(referenceSection.includes('href="' + resource.url + '" target="_blank" rel="noopener noreferrer"'), product.slug + ': safe, crawlable external reference');
      assert(referenceSection.includes(escape(resource.title)), product.slug + ': descriptive reference link');
    }
    if (/vacuum/.test(product.slug)) assert(resources[0].url.endsWith('/Vacuum_packing'), 'Vacuum machine must have vacuum references before conveyor references');
    if (/carton-taping/.test(product.slug)) assert(resources[0].publisher === 'International Safe Transit Association', 'Carton line must have transport-packaging references');
    const pricing = machinePriceGuidance(product.slug);
    assert.deepEqual(entity.offers, machinePriceOffers(pricing, canonicalBase + '/products/' + product.slug));
    if (pricing) for (const item of pricing.items) assert(html.includes(escape(formatMachinePrice(item.amount))), product.slug + ': published price is visible');
    const technicalText = html.split('id="technical-specifications"')[1]?.split('</section>')[0] || '';
    assert(!/\bkV\b/.test(technicalText), product.slug + ': no guessed electrical ratings');
    if (/band.*seal/i.test(product.title)) assert(!/\b100\s*m\/min/i.test(technicalText));
    results.push({ slug: product.slug, status: response.status, descriptionLength: decodedDescription.length, description, resourceUrls: resources.map(resource => resource.url), structuredSpecifications: entity.additionalProperty.length });
  }
  const sitemapResponse = await request('/sitemap.xml'); assert.equal(sitemapResponse.status, 200);
  const sitemap = await sitemapResponse.text();
  for (const product of products) {
    const entry = sitemap.split('<url>').find(value => value.includes('<loc>' + canonicalBase + '/products/' + product.slug + '</loc>'));
    assert(entry?.includes('<lastmod>' + modifiedDates.get(product.slug)), product.slug + ': sitemap matches the visible and structured update date');
  }
  const robotsResponse = await request('/robots.txt'); assert.equal(robotsResponse.status, 200);
  const robots = await robotsResponse.text();
  assert(robots.includes('Sitemap: ' + canonicalBase + '/sitemap.xml'), 'Robots file declares the canonical sitemap');
  const reportPath = process.env.MACHINE_VERIFY_REPORT || '.tmp/machine-page-validation.json';
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, JSON.stringify({ base, checkedAt: new Date().toISOString(), pages: results, passed: true }, null, 2));
  console.log('Passed: all 33 product pages; unique search/social descriptions, product specifications and WebPage schema, relevant external links, canonical URLs, anchors, price guidance and consistent sitemap dates.');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
