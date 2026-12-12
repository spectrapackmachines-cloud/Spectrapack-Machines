import type { ProductData } from './data';
import { buildMetaDescription } from './seo';
import { machineDetailsModifiedAt } from './machine-purchase-details';

export const MACHINE_PRODUCT_SEO_UPDATED_AT = '2026-12-12';

// Selection topics describe what to review, without adding unverified ratings.
const SELECTION_SUMMARIES: Readonly<Record<string, string>> = {
  'automatic-carton-taping-with-box-strapping': 'Compare carton sizes, tape and strap options for your packing line.',
  'semi-automatic-web-sealer-with-shrink-tunnel-bottles': 'Review bottle grouping, film and finished bundle output.',
  'web-sealer-machine': 'Compare shrink film sealing, feeding options and tunnel integration.',
  'automatic-turntable-machine': 'Review bottle accumulation, transfer height and conveyor integration.',
  'automatic-capping-machine': 'Compare bottle closures, cap feeding and torque requirements.',
  'automatic-bottle-labeling-machine': 'Review label placement, bottle formats and roll specifications.',
  'automatic-liquid-filling-line-setup': 'Compare filling, capping, labeling and conveyor integration.',
  'auger-filler-machine': 'Review powder dosing, fill weights, auger tooling and cleaning.',
  '6-head-liquid-filling-machine': 'Review fill volumes, nozzle options and per-head accuracy trials.',
  'automatic-web-sealer-with-shrink-tunnel-bottles': 'Review bottle grouping, shrink film and line integration.',
  'portable-shrink-tunnel': 'Review pack clearance, shrink film and installation requirements.',
  'shrink-tunnel-machine': 'Compare tunnel openings, film requirements and conveyor options.',
  'l-sealer-with-shrink-tunnel-machine': 'Review pack sizes, shrink film and sealing station options.',
  'sleeve-shrink-wrapping-machine': 'Review container sizes, sleeve placement and shrink trials.',
  'semi-automatic-web-sealer-with-shrink-tunnel': 'Review carton dimensions, operator loading and shrink film.',
  'pallet-stretch-wrapping': 'Compare pallet sizes, load weights, film options and wrap patterns.',
  'double-door-chamber-vacuum-machine-with-conveyor': 'Review chamber fit, bag seals and product trials.',
  'heavy-duty-roller-conveyor': 'Review carton loads, roller spacing, transfer heights and layout.',
  'flexible-roller-conveyor': 'Review adjustable layouts, carton handling and loading access.',
  'heavy-duty-slat-chain-conveyor': 'Review product loads, slat layout and packing line transfers.',
  'u-type-slat-conveyor': 'Review return layouts, product transfers and working heights.',
  'pvc-belt-conveyor': 'Compare belt widths, product handling and line integration.',
  'modular-belt-conveyor': 'Review belt layout, product support and cleaning access.',
  'horizontal-band-sealer-machine': 'Review pouch materials, filled weights and conveyor support.',
  'horizontal-band-sealer-master-model': 'Review pouch sizes, seal quality and handling options.',
  'vertical-band-sealer-machine-indian-model': 'Review upright pouch support, materials and seal trials.',
  'automatic-web-sealer-with-shrink-tunnel-box': 'Review carton sizes, shrink film and conveyor integration.',
  'band-sealer-machine': 'Compare pouch materials, seal settings and continuous feeding.',
  'tube-sealing-machine': 'Review tube materials, dimensions, coding options and closure trials.',
  'impulse-sealing-machine': 'Review bag materials, seal lengths and operator handling.',
  'dh-sealing-machine': 'Review bag sizes, seal requirements and working height.',
  'pneumatic-vertical-sealing-machine-flame-proof': 'Review bag sizes, air supply and model documentation.',
  'mobile-sealer-machine': 'Review bag positioning, seal lengths and movable stand access.',
};

export function plainProductText(value: string) {
  return value.replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/\s+/g, ' ').trim();
}

export function machineProductDescription(product: Pick<ProductData, 'slug' | 'title' | 'shortDesc'> & { seoDesc?: string }) {
  const summary = SELECTION_SUMMARIES[product.slug];
  if (!summary) return buildMetaDescription(plainProductText(product.seoDesc || ''), plainProductText(product.shortDesc));
  const description = `${plainProductText(product.title)}. ${summary}`;
  const branded = `${description} Get a quote from Spectra Pack Machines.`;
  return buildMetaDescription(branded.length <= 160 ? branded : `${description} Request a quote.`, product.shortDesc);
}

export function machineProductModifiedAt(slug: string, storedDate: string) {
  const detailsDate = machineDetailsModifiedAt(slug, storedDate);
  return new Date(Math.max(detailsDate?.getTime() || 0, Date.parse(MACHINE_PRODUCT_SEO_UPDATED_AT)));
}
