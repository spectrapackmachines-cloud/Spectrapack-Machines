import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MACHINE_PURCHASE_DETAILS, machinePurchaseDetails, machineDetailsModifiedAt } from '../src/lib/machine-purchase-details';
import { machineBuyingGuide } from '../src/lib/machine-buying-guide';
import { machineSpecificationDisplay } from '../src/lib/machine-specification-display';
import { MACHINE_PRICE_GUIDANCE, machinePriceGuidance, machinePriceOffers, machinePriceSummary } from '../src/lib/machine-price-guidance';
import type { ProductData } from '../src/lib/products';

const snapshotPath = process.env.MACHINE_CATALOGUE_SNAPSHOT;
const products: ProductData[] = snapshotPath ? JSON.parse(readFileSync(snapshotPath, 'utf8')) : Object.keys(MACHINE_PURCHASE_DETAILS).map(slug => ({
  slug, title: slug.replace(/-/g, ' '), modelNo: '', category: '', shortDesc: '', description: '', features: [], specs: {}, faqs: [], image: '', imageAlt: '',
}));
assert.equal(Object.keys(MACHINE_PURCHASE_DETAILS).length, 33);
assert.equal(products.length, 33, 'Validate the full public catalogue');
for (const product of products) {
  const details = machinePurchaseDetails(product.slug);
  assert(details, 'Missing original product guidance: ' + product.slug);
  assert(details.overview.length > 200);
  assert.equal(details.requirements.length, 4);
  assert.equal(details.priceFactors.length, 3);
  assert(details.trial.length > 80);
  assert(!/suntech|guaranteed|certified|₹|\bRs\.?\s*\d/i.test(JSON.stringify(details)), 'No unverified supplier ratings, certifications or prices in public guidance');
  assert.equal(machineBuyingGuide(product).overview, details.overview);
  const displayed = machineSpecificationDisplay(product);
  assert.notEqual(displayed.specs, product.specs, 'Never mutate stored source specifications');
  assert(!Object.entries(displayed.specs).some(([key, value]) => /voltage/i.test(key) && /\bkV\b/i.test(value)));
}
assert.equal(new Set(Object.values(MACHINE_PURCHASE_DETAILS).map(detail => detail.overview)).size, 33, 'Model descriptions are distinct');
assert(machinePurchaseDetails('pallet-stretch-wrapping-machine'));
assert.equal(machinePurchaseDetails('unknown-new-product'), undefined);
assert.equal(machineDetailsModifiedAt('pvc-belt-conveyor', '2026-12-01')?.toISOString(), '2026-12-11T00:00:00.000Z');
assert.equal(machineDetailsModifiedAt('pvc-belt-conveyor', '2026-12-20')?.toISOString(), '2026-12-20T00:00:00.000Z', 'Keep later CMS edits');
assert.equal(machineDetailsModifiedAt('unknown-new-product', 'invalid'), undefined);
const base = products.find(product => product.slug === 'band-sealer-machine')!;
const suspect = { ...base, title: 'Band Sealer Machine', modelNo: 'MODEL-A', specs: { Voltage: '12 kV', 'Sealing Speed': '100 m/min', Dimensions: '1570 x 620 mm', 'Model No.': 'MODEL-B' } };
const safe = machineSpecificationDisplay(suspect);
assert.equal(safe.modelNo, '');
assert.equal(safe.specs.Dimensions, '1570 x 620 mm');
assert(safe.specs.Voltage.includes('Confirm'));
assert(safe.specs['Sealing Speed'].includes('Confirm'));
assert.equal(suspect.specs.Voltage, '12 kV');
const metreRate = machinePriceGuidance('pvc-belt-conveyor')!;
assert(machinePriceSummary(metreRate).includes('per metre'));
assert.equal(machinePriceOffers(metreRate, 'https://example.test'), undefined);
const line = machinePriceGuidance('automatic-liquid-filling-line-setup')!;
assert.equal(machinePriceOffers(line, 'https://example.test'), undefined, 'A filling station is not the complete line price');
assert(line.note.includes('Filling-station'));
assert.equal(machinePriceGuidance('pneumatic-vertical-sealing-machine-flame-proof'), undefined, 'An ordinary pneumatic sealer is not a flame-proof price comparison');
assert.equal(machinePriceGuidance('auger-filler-machine'), undefined, 'No invented price for an unmatched product');
assert.equal(machinePriceOffers(machinePriceGuidance('portable-shrink-tunnel'), 'https://example.test')?.['@type'], 'Offer');
assert.equal(machinePriceOffers(machinePriceGuidance('shrink-tunnel-machine'), 'https://example.test')?.['@type'], 'AggregateOffer');
assert.equal(Object.keys(MACHINE_PRICE_GUIDANCE).length, 21);
assert.equal(Object.values(MACHINE_PRICE_GUIDANCE).filter(price => price.scope === 'machine').length, 16);
assert.equal(Object.values(MACHINE_PRICE_GUIDANCE).filter(price => price.scope === 'components').length, 4);
for (const pricing of Object.values(MACHINE_PRICE_GUIDANCE)) {
  assert(pricing.items.length);
  for (const item of pricing.items) assert(Number.isFinite(item.amount) && item.amount > 0);
}
console.log('Passed: all 33 machine descriptions, requirements, quotation factors, aliases, content dates, source preservation and uncertain-unit handling.');
