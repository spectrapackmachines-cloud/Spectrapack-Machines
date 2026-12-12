import type { ProductData } from './data';

export type MachineResource = { title: string; url: string; publisher: string; description: string };

// Editorial references checked on 12 December 2026. These explain processes;
// they do not certify a Spectra model or establish its rated specifications.
const RESOURCES = {
  shrink: {
    title: 'Shrink film materials and wrapping methods',
    url: 'https://en.wikipedia.org/wiki/Shrink_wrap',
    publisher: 'Wikipedia',
    description: 'Background on shrink film and the use of heat in wrapping products and bundles.',
  },
  heat: {
    title: 'Heat sealing methods and seal quality',
    url: 'https://en.wikipedia.org/wiki/Heat_sealer',
    publisher: 'Wikipedia',
    description: 'An introduction to heat sealing processes and ways to evaluate a finished seal.',
  },
  vacuum: {
    title: 'Vacuum packaging processes and equipment types',
    url: 'https://en.wikipedia.org/wiki/Vacuum_packing',
    publisher: 'Wikipedia',
    description: 'Background on removing air from packaging and the different arrangements of vacuum equipment.',
  },
  conveyor: {
    title: 'Conveyor types and material handling',
    url: 'https://en.wikipedia.org/wiki/Conveyor_system',
    publisher: 'Wikipedia',
    description: 'An overview of conveyor arrangements used to move products between production stations.',
  },
  stretch: {
    title: 'Stretch film and pallet wrapping',
    url: 'https://en.wikipedia.org/wiki/Stretch_wrap',
    publisher: 'Wikipedia',
    description: 'Background on stretch film and equipment used to wrap and hold pallet loads together.',
  },
  transit: {
    title: 'Transport packaging test procedures',
    url: 'https://ista.org/test_procedures.php',
    publisher: 'International Safe Transit Association',
    description: 'Find test procedures for assessing how a packaged product performs during distribution.',
  },
  machinery: {
    title: 'Packaging machinery and operator safety',
    url: 'https://www.hse.gov.uk/food/safety-hazards/package.htm',
    publisher: 'UK Health and Safety Executive',
    description: 'General guidance on access, guarding and safe work around packaging equipment.',
  },
  bottling: {
    title: 'How a bottling line connects its stations',
    url: 'https://en.wikipedia.org/wiki/Bottling_line',
    publisher: 'Wikipedia',
    description: 'An overview of filling, closure and labeling stages in a bottle production line.',
  },
  barcode: {
    title: 'Barcode quality verification guidelines',
    url: 'https://ref.gs1.org/guidelines/barcode-verification/',
    publisher: 'GS1',
    description: 'Reference guidance for reviewing barcode print quality and encoded data on packaging labels.',
  },
  closure: {
    title: 'Bottle closure types and lining materials',
    url: 'https://en.wikipedia.org/wiki/Bottle_cap',
    publisher: 'Wikipedia',
    description: 'Background on bottle closure formats to help describe the cap samples for a machine trial.',
  },
} satisfies Record<string, MachineResource>;

export function machineResources(product: Pick<ProductData, 'slug' | 'title' | 'category'>): MachineResource[] {
  const name = `${product.slug} ${product.title}`.toLowerCase();
  if (/vacuum/.test(name)) return [RESOURCES.vacuum, RESOURCES.machinery];
  if (/pallet|stretch/.test(name)) return [RESOURCES.stretch, RESOURCES.transit];
  if (/carton-taping|strapping/.test(name)) return [RESOURCES.transit, RESOURCES.machinery];
  if (/conveyor|turntable/.test(name)) return [RESOURCES.conveyor, RESOURCES.machinery];
  if (/label/.test(name)) return [RESOURCES.barcode, RESOURCES.bottling];
  if (/capping/.test(name)) return [RESOURCES.closure, RESOURCES.bottling];
  if (/liquid.*filling/.test(name)) return [RESOURCES.bottling, RESOURCES.machinery];
  if (/shrink|web.sealer|l[ -]sealer/.test(name)) return [RESOURCES.shrink, RESOURCES.machinery];
  if (/seal/.test(name)) return [RESOURCES.heat, RESOURCES.machinery];
  return [RESOURCES.machinery];
}
