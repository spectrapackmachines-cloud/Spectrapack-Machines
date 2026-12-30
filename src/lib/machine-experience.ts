import type { ProductData } from './data';
import { machineOperation } from './machine-operation';

// Original embedded catalogue photos, with their original PDF alpha masks.
// These are single views, never evidence of unseen sides or a 3D model.
export const catalogueReferences: Record<string, { image: string; source: string; capacity?: string }> = {
  'automatic-web-sealer-with-shrink-tunnel-box': { image: '/images/machine-references/spawst-202.png', source: 'Catalogue page 3 · SPAWST-202', capacity: '10–12 boxes/min' },
  'semi-automatic-web-sealer-with-shrink-tunnel': { image: '/images/machine-references/spsawst-204.png', source: 'Catalogue page 3 · SPSAWST-204', capacity: '5 boxes/min' },
  'fully-automatic-l-sealer-with-shrink-tunnel-machine': { image: '/images/machine-references/spalst-303.png', source: 'Catalogue page 4 · SPALST-303' },
  'l-sealer-with-shrink-tunnel-machine': { image: '/images/machine-references/splst-302.png', source: 'Catalogue page 4 · SPLST-302' },
  'pvc-belt-conveyor': { image: '/images/machine-references/pvc-belt-conveyor.png', source: 'Original catalogue PVC conveyor view · page 8' },
  'shrink-tunnel-machine': { image: '/images/machine-references/spst-101.png', source: 'Original catalogue SPST-101 view · page 1' },
  'pneumatic-vertical-sealing-machine-flame-proof': { image: '/images/machine-references/sppfs.png', source: 'Original catalogue SPPFS view · page 6' },
};

// Read-only alpha extents of unchanged catalogue PNGs and owner reference. Fit the
// complete visible machine with a 16px native margin, rather than fitting its
// empty transparent canvas. Re-audit these extents if an asset is replaced.
export const referenceImageFrames: Record<string, { width: number; height: number; alpha: readonly [number, number, number, number] }> = {
  '/images/machine-references/spawst-202.png': { width: 615, height: 615, alpha: [16, 113, 612, 526] },
  '/images/machine-references/spsawst-204.png': { width: 450, height: 395, alpha: [2, 2, 449, 392] },
  '/images/machine-references/spalst-303.png': { width: 648, height: 648, alpha: [53, 178, 498, 470] },
  '/images/machine-references/splst-302.png': { width: 512, height: 512, alpha: [37, 62, 466, 446] },
  '/images/machine-references/pvc-belt-conveyor.png': { width: 419, height: 484, alpha: [18, 140, 406, 383] },
  '/images/machine-references/spst-101.png': { width: 330, height: 757, alpha: [0, 59, 330, 488] },
  '/images/machine-references/sppfs.png': { width: 357, height: 343, alpha: [0, 0, 357, 343] },
  '/images/hero/cutouts/automatic-carton-taping-strapping-v2.png': { width: 1280, height: 720, alpha: [541, 172, 885, 597] },
};

export function referenceImageViewBox(src: string) {
  if (!Object.hasOwn(referenceImageFrames, src)) return undefined;
  const { width, height, alpha: [left, top, right, bottom] } = referenceImageFrames[src];
  const inset = [Math.max(0, top - 16) / height, Math.max(0, width - right - 16) / width, Math.max(0, height - bottom - 16) / height, Math.max(0, left - 16) / width];
  // Round outwards: even faint non-zero alpha pixels stay inside the view box.
  return `inset(${inset.map(value => `${Math.floor(value * 1000000) / 10000}%`).join(' ')})`;
}

export function plainCarouselText(value: string) {
  return value.replace(/<[^>]*>/g, ' ').replace(/!?(?:\[([^\]]+)\])\([^)]*\)/g, '$1').replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim();
}

// Complete, conservative summaries: CMS excerpts may end mid-sentence.
const heroSummaries: Readonly<Record<string, string>> = {
  'automatic-web-sealer-with-shrink-tunnel-box': 'Automatic web sealer and shrink-tunnel configuration for carton packs. Confirm the film, pack size and supplied layout.',
  'semi-automatic-web-sealer-with-shrink-tunnel': 'Operator-loaded carton sealing and shrink-tunnel configuration. Confirm the supplied sealer and tunnel arrangement.',
  'fully-automatic-l-sealer-with-shrink-tunnel-machine': 'SPALST-303 automatic L-sealer with shrink tunnel. Confirm the product, film and complete loading-to-output sequence in a trial.',
  'l-sealer-with-shrink-tunnel-machine': 'SPLST-302 semi-automatic L-sealer and shrink-tunnel configuration. Manual loading and model-specific operating steps apply.',
  'featured-liquid-filling-line': 'A liquid-filling layout reference. Confirm the supplied filling stations, container handling and transfer arrangement.',
  'featured-atta-packaging-line': 'An atta packing-line layout reference. The complete dosing, bag-closing and transfer arrangement needs confirmation.',
  'automatic-web-sealer-with-shrink-tunnel-bottles': 'Bottle shrink-wrapping configuration for grouped packs. Confirm the exact film, sealer and tunnel arrangement.',
  'band-sealer-machine': 'Continuous band sealing for compatible filled pouches. Confirm pouch support, seal settings and actual band engagement.',
  'pneumatic-impulse-sealing': 'Pneumatic bag-sealing equipment for compatible materials. Confirm the model, bag support and actual jaw contact.',
  'pvc-belt-conveyor': 'A belt conveyor for supported product transfer between stations. Confirm belt width, load and infeed/outfeed arrangements.',
  'pallet-stretch-wrapping': 'Stretch-film wrapping for compatible palletised loads. Confirm load stability, dimensions and the supplied configuration.',
  'sleeve-shrink-wrapping-machine': 'Sleeve and shrink-packaging options for compatible products. Confirm the actual film path and tunnel arrangement.',
  'automatic-carton-taping-with-box-strapping': 'Carton taping and strapping selection for dispatch packs. Confirm the supplied taping and strapping arrangement.',
  'double-door-chamber-vacuum-machine-with-conveyor': 'Conveyor-linked double-door chamber vacuum reference. Confirm bag size, chamber fit and the complete transfer layout.',
  'portable-shrink-tunnel': 'Portable shrink-tunnel configuration for compatible pre-wrapped packs. Confirm tunnel clearance and conveyor arrangement.',
  '6-head-liquid-filling-machine': 'Six-head liquid-filling configuration for compatible containers. Confirm the product, fill volume and supplied head arrangement.',
  'auger-filler-machine': 'Auger-based powder dosing for compatible bags or containers. Confirm powder flow, dose size and loading arrangement.',
  'automatic-bottle-labeling-machine': 'Bottle-label application equipment for compatible containers and labels. Confirm label placement and bottle dimensions.',
  'automatic-capping-machine': 'Capping equipment for compatible bottles and closures. Confirm cap feeding, torque and container handling in a trial.',
  'automatic-liquid-filling-line-setup': 'A liquid-filling line reference. Confirm the supplied filling stations, container handling and complete transfer sequence.',
  'automatic-turntable-machine': 'A rotary table for accumulating and guiding upright containers. Confirm container stability and conveyor transfer heights.',
  'piston-paste-filling-machine': 'Piston dosing equipment for compatible pastes and viscous products. Confirm viscosity, dose range and container fit.',
  'semi-automatic-volumetric-piston-liquid-filling-machine': 'Semi-automatic volumetric piston filling for compatible liquids. Confirm product viscosity, dose volume and operator loading.',
  'web-sealer-machine': 'Web-sealing and shrink-tunnel options for compatible packs. Select the exact configuration with a product and film trial.',
  'shrink-tunnel-machine': 'SPST-101 heat-shrink tunnel reference. Products require suitable film wrapping before tunnel finishing.',
  'flexible-roller-conveyor': 'An extendable roller conveyor for supported carton handling. Confirm loading access, frame position and transfer layout.',
  'modular-belt-conveyor': 'A modular-belt conveyor for supported pack transfer. Confirm belt dimensions, guide positions and discharge support.',
};

export function machineHeroSummary(slugOrId: string, fallback: string) {
  if (Object.hasOwn(heroSummaries, slugOrId)) return heroSummaries[slugOrId];
  const text = plainCarouselText(fallback);
  return text && !/\b(and|other|to|with|for|of|filling|capping)[.,;:!?]*$/i.test(text)
    ? /[.!?]$/.test(text) ? text : `${text}.`
    : 'Confirm the machine configuration, product dimensions and loading arrangement with a sample trial.';
}

export function machineHeroTitle(slugOrId: string, fallback: string) {
  if (slugOrId === 'pneumatic-impulse-sealing') return 'SPPFS Pneumatic Vertical Sealer';
  return slugOrId === 'semi-automatic-volumetric-piston-liquid-filling-machine'
    ? 'Semi-Automatic Volumetric Piston Liquid Filling Machine'
    : plainCarouselText(fallback);
}

export function heroReferenceNotice(slideId: string, slug?: string) {
  if (slideId === 'featured-liquid-filling-line' || slideId === 'featured-atta-packaging-line' || slug === 'automatic-liquid-filling-line-setup') return 'Layout reference · source and full-cycle/360 data unverified.';
  if (slug === 'automatic-carton-taping-with-box-strapping') return 'Carton-strapping reference · integrated taping/video/360 unverified.';
  if (slug === 'automatic-web-sealer-with-shrink-tunnel-bottles') return 'Original source crops the lower assembly · complete reference needed.';
  if (slug === '6-head-liquid-filling-machine') return 'Original source crops cable/foot details · complete reference needed.';
  if (slug === 'double-door-chamber-vacuum-machine-with-conveyor') return 'Original source crops a conveyor end · complete reference needed.';
  if (slideId === 'pneumatic-impulse-sealing') return 'Shown: SPPFS static reference · verified operation and 360 unavailable.';
  if (slug === 'web-sealer-machine') return 'Range reference · exact configuration needs confirmation.';
  return 'Static reference · verified operating video and 360 unavailable.';
}

export function heroReferenceImage(slideId: string, slug?: string) {
  if (slideId === 'pneumatic-impulse-sealing') return '/images/machine-references/sppfs.png';
  if (slug === 'automatic-carton-taping-with-box-strapping') return '/images/hero/cutouts/automatic-carton-taping-strapping-v2.png';
  if (slideId === 'featured-liquid-filling-line' || slug === 'automatic-liquid-filling-line-setup') return '/images/machine-references/liquid-line-photo-reference.png';
  return slug ? catalogueReferences[slug]?.image : undefined;
}

export function machineModelIdentifier(value?: string) {
  const model = value?.trim();
  return model && !/^(catalog\s*range|not\s*published|n\/?a)$/i.test(model) ? model : undefined;
}

export function productionSpecification(specs: ProductData['specs']) {
  const entry = Object.entries(specs).find(([key, value]) =>
    /speed|throughput|output|production|capacity/i.test(key) &&
    /(?:pack|bottle|pouch|carton|bundle|cycle|piece|kg|meter|metre|\bm)\s*(?:s\s*)?(?:\/|per\s)(?:min|hour|hr|h\b)|(?:rpm|bpm|ppm)\b/i.test(value) &&
    !/\bconfirm\b|on request/i.test(value),
  );
  return entry ? `${entry[0]}: ${entry[1]}` : undefined;
}

const priorityWorkflows: Record<string, readonly [string, string, string]> = {
  'automatic-web-sealer-with-shrink-tunnel-box': [
    'Present a stable carton on the specified infeed; confirm its dimensions and film clearance.',
    'The web-sealing line encloses and seals the film before the matched shrink tunnel. The exact feed and film path need a same-model demonstration.',
    'A wrapped carton leaves for cooling and inspection. A complete, continuous loading-to-output recording is still needed for this model.',
  ],
  'semi-automatic-web-sealer-with-shrink-tunnel': [
    'An operator places the carton on the front loading table. Keep the carton supported and hands clear before processing.',
    'The specified sealing and tunnel sequence follows operator loading. The available reviewed clip shows placement only.',
    'Inspect the cooled wrapped pack and seal. Full film contact, tunnel transfer and finished output are not established by the loading-only clip.',
  ],
  'fully-automatic-l-sealer-with-shrink-tunnel-machine': [
    'Present the product in compatible folded film using the model-specific infeed arrangement.',
    'SPALST-303 is the catalogue fully automatic L-sealer with tunnel. A verified same-model feed and sealing sequence is required before animating its hidden mechanisms.',
    'Inspect the cooled shrink-wrapped pack. No complete reviewed SPALST-303 operating video is available locally.',
  ],
  'l-sealer-with-shrink-tunnel-machine': [
    'Manually position the supported product inside the folded film on the sealing bed.',
    'SPLST-302 is the catalogue semi-automatic L-sealer with tunnel. Use the supplied handle and agreed operating procedure; it is distinct from SPALST-303.',
    'After the specified seal and tunnel sequence, cool and inspect the pack. A complete same-model operating video is not yet available.',
  ],
};

export function machineWorkflow(slug?: string) {
  if (!slug) return undefined;
  return priorityWorkflows[slug] ?? machineOperation(slug)?.steps;
}
