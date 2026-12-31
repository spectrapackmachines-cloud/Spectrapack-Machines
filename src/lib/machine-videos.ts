import manifest from '@/content/machine-videos.json';
import { PRODUCTS, type ProductData } from './data';
import type { HeroCarouselSlide, CategoryCardData } from './home-hero';
import { catalogueReferences, machineModelIdentifier, productionSpecification, plainCarouselText, machineHeroSummary, machineHeroTitle, heroReferenceImage } from './machine-experience';

export type MachineVideo = {
  title: string;
  description: string;
  src: string;
  poster: string;
  uploadedAt: string;
  durationSeconds: number;
  source: 'higgsfield' | 'gemini';
  reviewed: boolean;
  verification: { exactModel: boolean; fullCycle: boolean; backgroundFree: boolean; silent: boolean };
};

// Illustrations are display-only and never supply verified product video metadata.
export type DisplayVideo = Pick<MachineVideo, 'src' | 'poster' | 'title' | 'durationSeconds'> & { source: MachineVideo['source'] | 'supplied'; illustration?: boolean };

export const automaticLHref = '/products/automatic-l-sealer-spalst-303';
export const automaticLSlug = 'fully-automatic-l-sealer-with-shrink-tunnel-machine';
export const cartonWrapper: ProductData = {
  slug: 'carton-stretch-wrapping-machine',
  title: 'Carton Stretch Wrapping Machine',
  category: 'Carton Stretch Wrapping',
  modelNo: '',
  shortDesc: 'Wrap individual cartons in stretch film before dispatch.',
  description: 'The turntable rotates the carton while the film carriage feeds stretch film around the box. Share the carton dimensions, weight and required output to check the setup with your own packs.',
  image: '/images/machine-videos/v2-carton-wrap.webp',
  imageAlt: 'Carton on the stretch wrapping turntable',
  features: ['Rotating carton platform', 'Vertical film carriage', 'Stretch film wrapping for individual cartons'],
  specs: {},
  faqs: [],
};

export const pasteFiller: ProductData = {
  slug: 'piston-paste-filling-machine',
  title: 'Piston Paste Filling Machine',
  category: 'Piston Paste Filling Machine',
  categorySlug: 'piston-paste-filling-machine',
  modelNo: '',
  shortDesc: 'Dispense measured portions of paste into jars and other containers.',
  description: 'The hopper feeds paste into a piston dosing system. The piston delivers each portion through the filling nozzle. Share your product consistency, fill quantity and container opening size for a sample trial.',
  image: '/images/machine-videos/v2-paste.webp',
  imageAlt: 'Piston paste filler with hopper and dispensing nozzle',
  features: ['Hopper feed', 'Piston dosing', 'Nozzle dispensing into containers'],
  specs: {},
  faqs: [],
};

const verticalBandSlug = 'vertical-band-sealer-machine-indian-model';
export const augerFeeder: ProductData = {
  slug: 'automatic-auger-powder-filling-machine-with-screw-conveyor-feeder',
  title: 'Automatic Auger Powder Filling Machine with Screw Conveyor Feeder',
  category: 'Auger Filler Machine',
  categorySlug: 'auger-filler-machine',
  modelNo: '',
  shortDesc: 'A screw conveyor feeds powder into the auger hopper for measured filling.',
  description: 'The inclined screw conveyor transfers powder from a low loading hopper to the filling head. The auger dispenses each portion into the container below. Share the powder type, target fill weight and container size to arrange a trial.',
  image: '/images/machine-videos/v2-auger-feeder.webp',
  imageAlt: 'Auger powder filler with inclined screw conveyor and loading hopper',
  features: ['Low loading hopper', 'Inclined screw conveyor', 'Auger dosing into containers'],
  specs: {},
  faqs: [],
};

export const volumetricFiller: ProductData = {
  slug: 'semi-automatic-volumetric-piston-liquid-filling-machine',
  title: 'Semi-Automatic Volumetric Piston Liquid Filling Machine',
  category: 'Semi-Automatic Volumetric Piston Liquid Filling Machine',
  categorySlug: 'semi-automatic-volumetric-piston-liquid-filling-machine',
  modelNo: '',
  shortDesc: 'Fill bottles with measured portions of liquid using a semi-automatic piston filler.',
  description: 'The operator positions containers beneath the filling nozzles. A piston meters the liquid for each fill. Share your liquid type, fill volume and bottle dimensions to arrange a trial.',
  image: '/images/machine-videos/v2-volumetric.webp',
  imageAlt: 'Semi-automatic liquid filler with piston cylinders and filling nozzles',
  features: ['Volumetric piston dosing', 'Manual container placement', 'Liquid dispensing through filling nozzles'],
  specs: {},
  faqs: [],
};

// Each placement has a separate encode. Only the detail MP4 contains audio.
function suppliedClip(key: string, title: string) {
  const base = '/videos/machines/v2-' + key;
  const poster = '/images/machine-videos/v2-' + key;
  const card: DisplayVideo = {
    title, source: 'supplied', durationSeconds: 10, illustration: true,
    src: base + '-card.mp4', poster: poster + '-card.webp',
  };
  return {
    card,
    hero: { ...card, src: base + '-hero.webm', poster: poster + '-hero.webp' },
    product: { ...card, src: base + '.mp4', poster: poster + '.webp' },
  };
}

const lSealer = suppliedClip('l-sealer', 'Automatic L Sealer with Shrink Tunnel');
export const automaticLPreview = lSealer.card;
const supplied = new Map([
  [automaticLSlug, lSealer],
  ['flexible-roller-conveyor', suppliedClip('flexible', 'Flexible Roller Conveyor')],
  ['modular-belt-conveyor', suppliedClip('modular', 'Modular Belt Conveyor')],
  ['portable-shrink-tunnel', suppliedClip('portable', 'Portable Shrink Tunnel Machine')],
  [volumetricFiller.slug, suppliedClip('volumetric', volumetricFiller.title)],
  [verticalBandSlug, suppliedClip('vertical-band', 'Vertical Band Sealer Machine')],
  ['auger-filler-machine', suppliedClip('auger', 'Auger Filler Machine')],
  [augerFeeder.slug, suppliedClip('auger-feeder', augerFeeder.title)],
  ['semi-automatic-web-sealer-with-shrink-tunnel', suppliedClip('semi-web', 'Semi-Automatic Web Sealer with Shrink Tunnel')],
  ['automatic-capping-machine', suppliedClip('capping', 'Automatic Bottle Capping Machine')],
  ['automatic-turntable-machine', suppliedClip('turntable', 'Automatic Turntable Machine')],
  [pasteFiller.slug, suppliedClip('paste', pasteFiller.title)],
  ['automatic-liquid-filling-line-setup', suppliedClip('liquid-line', 'Automatic Liquid Filling Line')],
  ['6-head-liquid-filling-machine', suppliedClip('six-head', '6 Head Liquid Filling Machine')],
  ['automatic-web-sealer-with-shrink-tunnel-box', suppliedClip('boxes', 'Automatic Web Sealer for Boxes')],
  ['automatic-web-sealer-with-shrink-tunnel-bottles', suppliedClip('bottles', 'Automatic Web Sealer for Bottles')],
  ['automatic-carton-taping-with-box-strapping', suppliedClip('taping', 'Automatic Carton Taping with Box Strapping')],
  ['automatic-bottle-labeling-machine', suppliedClip('labelling', 'Automatic Bottle Labelling Machine')],
  ['pallet-stretch-wrapping', suppliedClip('pallet', 'Pallet Stretch Wrapping Machine')],
  [cartonWrapper.slug, suppliedClip('carton-wrap', cartonWrapper.title)],
]);

export function machineIllustration(slug: string) {
  return supplied.get(slug)?.card;
}

export function productIllustration(slug: string) {
  return supplied.get(slug)?.product;
}

// Only reviewed, exported files belong here. Never publish generation URLs,
// unfinished jobs, or invented video metadata as working product demonstrations.
export function machineVideo(slug: string): MachineVideo | undefined {
  if (!Object.hasOwn(manifest, slug)) return undefined;
  const entry = (manifest as Record<string, unknown>)[slug];
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return undefined;
  const video = entry as Partial<MachineVideo>;
  if (video.reviewed !== true || (video.source !== 'higgsfield' && video.source !== 'gemini')) return undefined;
  if (!video.verification || video.verification.exactModel !== true || video.verification.fullCycle !== true || video.verification.backgroundFree !== true || video.verification.silent !== true) return undefined;
  if (typeof video.src !== 'string' || !/^\/videos\/machines\/[a-z0-9-]+\.(?:mp4|webm)$/.test(video.src)) return undefined;
  if (typeof video.poster !== 'string' || !/^\/images\/machine-videos\/[a-z0-9-]+\.(?:webp|jpg|png)$/.test(video.poster)) return undefined;
  if (typeof video.durationSeconds !== 'number' || !Number.isFinite(video.durationSeconds) || video.durationSeconds <= 0) return undefined;
  if (typeof video.uploadedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(video.uploadedAt) || !Number.isFinite(Date.parse(video.uploadedAt))) return undefined;
  if (typeof video.title !== 'string' || !video.title.trim() || typeof video.description !== 'string' || !video.description.trim()) return undefined;
  return video as MachineVideo;
}

export function machineVideoSchema(slug: string, baseUrl: string) {
  const video = machineVideo(slug);
  if (!video) return undefined;
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    '@id': `${baseUrl}/products/${slug}#machine-video`,
    name: video.title,
    description: video.description,
    thumbnailUrl: [new URL(video.poster, baseUrl).href],
    contentUrl: new URL(video.src, baseUrl).href,
    uploadDate: video.uploadedAt,
    duration: `PT${video.durationSeconds}S`,
    inLanguage: 'en-IN',
    publisher: { '@id': `${baseUrl}/#organization` },
    isPartOf: { '@id': `${baseUrl}/products/${slug}` },
  };
}

export function machineVideoMimeType(video: MachineVideo) {
  return video.src.endsWith('.webm') ? 'video/webm' : 'video/mp4';
}

export function categoryMachinePreview(category: CategoryCardData, products: ProductData[]) {
  const standalone = [cartonWrapper, augerFeeder].find(item => item.slug === category.slug);
  if (standalone) {
    return { image: standalone.image, imageAlt: standalone.imageAlt, machineSlug: standalone.slug, video: machineIllustration(standalone.slug) };
  }
  if (category.slug === 'band-sealing-machines') {
    const vertical = products.find(item => item.slug === verticalBandSlug);
    if (vertical) return { image: vertical.image, imageAlt: vertical.imageAlt, machineSlug: vertical.slug, video: machineIllustration(vertical.slug) };
  }
  if (category.slug === 'l-sealer-with-shrink-tunnel') {
    return {
      image: catalogueReferences[automaticLSlug].image,
      imageAlt: automaticLPreview.title,
      machineSlug: automaticLSlug,
      video: automaticLPreview,
    };
  }
  const candidates = products.filter(product => product.categorySlug === category.slug || product.category === category.name || product.slug === category.slug);
  const product = candidates.find(item => item.image === category.image) ?? candidates.find(item => item.slug === category.slug) ?? candidates[0];
  const reference = product && catalogueReferences[product.slug];
  const candidate: DisplayVideo | undefined = product && (machineIllustration(product.slug) ?? machineVideo(product.slug));
  // A category preview always depicts the same selected product as its poster.
  const video = candidate && Math.abs(candidate.durationSeconds - 10) <= 0.1 ? candidate : undefined;
  return {
    image: reference?.image || product?.image || category.image,
    imageAlt: product ? `${product.title} · category reference` : `${category.name} · category reference`,
    machineSlug: product?.slug,
    video,
  };
}

const heroModels: Record<string, string> = {
  'custom-1775110186198-wma4ln': 'automatic-web-sealer-with-shrink-tunnel-bottles',
  'custom-1775110170502-2x1dkv': 'pallet-stretch-wrapping',
  'pallet-stretch-wrapping-machines': 'pallet-stretch-wrapping',
  'featured-liquid-filling-line': 'automatic-liquid-filling-line-setup',
  'sealing-machines': 'band-sealer-machine',
  conveyors: 'pvc-belt-conveyor',
  'conveyor-systems': 'pvc-belt-conveyor',
  'shrink-wrapping-machines': 'sleeve-shrink-wrapping-machine',
  'automatic-web-sealer-with-shrink-tunnel-machines': 'automatic-web-sealer-with-shrink-tunnel-box',
  'automatic-web-sealer-with-shrink-tunnel-bottles': 'automatic-web-sealer-with-shrink-tunnel-bottles',
  'semi-automatic-web-sealer-with-shrink-tunnel': 'semi-automatic-web-sealer-with-shrink-tunnel',
  'automatic-carton-taping-with-box-strapping': 'automatic-carton-taping-with-box-strapping',
  'l-sealer-with-shrink-tunnel': 'l-sealer-with-shrink-tunnel-machine',
  'vacuum-packaging-machines': 'double-door-chamber-vacuum-machine-with-conveyor',
  'heavy-duty-shrink-tunnel-machines': 'portable-shrink-tunnel',
  '6-head-liquid-filling-machine': '6-head-liquid-filling-machine',
  'auger-filler-machine': 'auger-filler-machine',
  'automatic-bottle-labeling-machine': 'automatic-bottle-labeling-machine',
  'automatic-capping-machine': 'automatic-capping-machine',
  'automatic-liquid-filling-line-setup': 'automatic-liquid-filling-line-setup',
  'automatic-turntable-machine': 'automatic-turntable-machine',
  'piston-paste-filling-machine': 'piston-paste-filling-machine',
  'semi-automatic-volumetric-piston-liquid-filling-machine': 'semi-automatic-volumetric-piston-liquid-filling-machine',
};

export function heroMachineVideo(slideId: string, detailHref: string): DisplayVideo | undefined {
  const slug = slideId.startsWith('priority-') ? slideId.slice('priority-'.length) : slideId.startsWith('machine-video-')
    ? slideId.slice('machine-video-'.length)
    : Object.hasOwn(heroModels, slideId) ? heroModels[slideId] : undefined;
  if (!slug) return undefined;
  const matchesProduct = detailHref === `/products/${slug}`;
  if (slug === automaticLSlug && (matchesProduct || detailHref === automaticLHref)) return lSealer.hero;
  if (slideId === 'featured-liquid-filling-line' && detailHref === '/services/custom-design') return supplied.get(slug)?.hero;
  if ((slug === pasteFiller.slug || slug === volumetricFiller.slug) && detailHref === `/products/category/${slug}`) return supplied.get(slug)?.hero;
  if (!matchesProduct) return undefined;
  return supplied.get(slug)?.hero ?? machineVideo(slug);
}

const excludedHomeSlides = new Set([
  'web-sealer-machines',
  'sealing-machines',
  'pneumatic-impulse-sealing',
  'conveyors',
  'shrink-wrapping-machines',
  'vacuum-packaging-machines',
]);

// Keep the original carousel and place the four requested models first.
export function buildMachineVideoSlides(
  products: ProductData[],
  configuredSlides: HeroCarouselSlide[] = [],
): HeroCarouselSlide[] {
  const priorities = [
    ['automatic-web-sealer-with-shrink-tunnel-box'],
    ['semi-automatic-web-sealer-with-shrink-tunnel', 'semi-automatic-web-sealer-with-shrink-tunnel-box'],
    ['fully-automatic-l-sealer-with-shrink-tunnel-machine'],
    ['l-sealer-with-shrink-tunnel-machine', 'l-sealer-with-shrink-tunnel-machine-indian'],
  ];
  const chosen = priorities
    .map((slugs) => products.find((p) => slugs.includes(p.slug)) ?? PRODUCTS.find((p) => slugs.includes(p.slug)))
    .filter((p): p is ProductData => Boolean(p));
  const toSlide = (product: ProductData, priority = false): HeroCarouselSlide => {
    const quoteHref = `/contact?machine=${encodeURIComponent(product.title)}&source=home-hero`;
    const published = product.slug === cartonWrapper.slug || product.slug === augerFeeder.slug || products.some((p) => p.slug === product.slug);
    const reference = catalogueReferences[product.slug];
    return {
      id: `${priority ? 'priority' : 'machine-video'}-${product.slug}`,
      accent: product.modelNo ? `Model ${product.modelNo}` : 'Spectra Pack Machines',
      categoryName: product.category,
      title: product.slug === 'l-sealer-with-shrink-tunnel-machine' && priority ? 'Semi-Automatic L-Sealer with Shrink Tunnel' : product.title,
      subtitle: product.shortDesc,
      description: /^\$\d+$/.test(product.description.trim()) ? product.shortDesc : product.description.replace(/\s+/g, ' ').trim(),
      image: reference?.image || product.image,
      imageAlt: product.imageAlt || `${product.title} by Spectra Pack Machines`,
      machineCount: 1,
      detailHref: product.slug === automaticLSlug ? automaticLHref : published ? `/products/${product.slug}` : quoteHref,
      detailLabel: published || product.slug === automaticLSlug ? 'View Machine' : 'Enquire',
      quoteHref,
      highlights: product.features.slice(0, 2),
      sourceType: 'default',
      machineSlug: product.slug,
      modelNo: machineModelIdentifier(product.modelNo),
      productionSpec: reference?.capacity ? `Catalogue capacity: ${reference.capacity}` : productionSpecification(product.specs),
      referenceImage: reference?.image || product.image,
    };
  };
  const first = chosen.map((product) => toSlide(product, true));
  const firstLinks = new Set(first.map((slide) => slide.detailHref));
  const originals = configuredSlides.filter((slide) =>
    !excludedHomeSlides.has(slide.id) && !firstLinks.has(slide.detailHref)
  ).map((slide) => {
    if (slide.id === pasteFiller.slug || slide.id === volumetricFiller.slug || slide.id === 'featured-liquid-filling-line') {
      return { ...slide, machineSlug: heroModels[slide.id] };
    }
    const product = products.find((item) => slide.detailHref === `/products/${item.slug}`) ?? PRODUCTS.find((item) => item.slug === slide.id);
    return product ? { ...slide, machineSlug: product.slug, modelNo: machineModelIdentifier(product.modelNo), productionSpec: productionSpecification(product.specs), referenceImage: catalogueReferences[product.slug]?.image || product.image } : slide;
  });
  const attaIndex = originals.findIndex((slide) => slide.id === 'featured-atta-packaging-line');
  if (attaIndex > 0) originals.unshift(...originals.splice(attaIndex, 1));

  const existing = new Set([...first, ...originals].map((slide) => slide.detailHref));
  const supplemental = ['flexible-roller-conveyor', 'modular-belt-conveyor'];
  const extras = supplemental.map((slug) => products.find((product) => product.slug === slug)).filter((product): product is ProductData => Boolean(product) && !existing.has(`/products/${product!.slug}`)).map((product) => toSlide(product));
  const vertical = products.find(product => product.slug === verticalBandSlug);
  for (const product of [cartonWrapper, vertical, augerFeeder]) {
    if (product && !existing.has('/products/' + product.slug)) extras.push(toSlide(product));
  }
  return [...first, ...originals, ...extras].map((slide) => ({ ...slide, referenceImage: heroReferenceImage(slide.id, slide.machineSlug) || slide.referenceImage, imageAlt: ['featured-liquid-filling-line', 'featured-atta-packaging-line'].includes(slide.id) || slide.machineSlug === 'automatic-liquid-filling-line-setup' ? `${slide.title} layout reference; source and configuration unverified` : slide.imageAlt, title: machineHeroTitle(slide.machineSlug || slide.id, slide.title), subtitle: machineHeroSummary(slide.machineSlug || slide.id, slide.subtitle), description: plainCarouselText(slide.description) }));
}
