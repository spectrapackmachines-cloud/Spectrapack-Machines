import assert from 'node:assert/strict';
import { PRODUCTS } from '../src/lib/data';
import { buildMachineReference } from '../src/lib/machine-reference';
import { machineSearchFaqs } from '../src/lib/machine-search-faqs';
import { buildMetaDescription, canonicalizeProductSlug, completePageMetadata } from '../src/lib/seo';

const opening = 'Web sealers with shrink tunnels and L-sealers manufactured in Vasai near Mumbai.';
const second = ' Automatic and semi-automatic wrapping for bottle bundles and boxes.';
const raw = `${opening}${second} Request a quote.`;
assert.ok(raw.length > 160);
assert.equal(buildMetaDescription(raw, ''), opening + second, 'Keep complete sentences instead of a partial call to action');
const single = 'Compare the selected machine configuration with representative bottles and packaging materials while checking the available floor space, utilities, finished pack quality and installation scope';
assert.ok(single.length > 160);
assert.equal(buildMetaDescription(single, ''), single, 'Preserve an authored description when no complete sentence fits');
assert.equal(buildMetaDescription('  ', ' An authored fallback. '), 'An authored fallback.');
const metadata = completePageMetadata({title:'Packaging machine trial',description:raw,alternates:{canonical:'/factory'}});
assert.equal(metadata.description, opening + second);
assert.equal(metadata.openGraph?.description,metadata.description);
assert.equal(metadata.twitter?.description,metadata.description);

const reference = buildMachineReference(PRODUCTS);
for (const product of PRODUCTS) {
  assert.ok(reference.includes(`/products/${canonicalizeProductSlug(product.slug)})`), `Discoverable model ${product.slug}`);
  const faqs = machineSearchFaqs(product);
  assert.ok(faqs.some(faq => faq.q.startsWith('What is ') && faq.q.endsWith(' used for?') && faq.a.length > 20));
  assert.ok(faqs.some(faq => faq.q.startsWith('Does Spectra Pack Machines manufacture ') && faq.a.length > 40));
  assert.equal(new Set(faqs.map(faq=>faq.q.toLowerCase())).size,faqs.length);
}
assert.match(reference, /established in 2025/i);
assert.ok(reference.includes('dates to 2001'));
assert.ok(reference.includes('Other catalog machine families are offered for supply'));
assert.ok(!reference.includes('/admin') && !reference.includes('/api/'));
assert.equal(buildMachineReference([PRODUCTS[0],PRODUCTS[0]]).match(new RegExp(`/products/${PRODUCTS[0].slug}\\)`, 'g'))?.length,1);
console.log(`PASS: complete metadata sentences, matching social descriptions, ${PRODUCTS.length} model references and factual buyer answers.`);
