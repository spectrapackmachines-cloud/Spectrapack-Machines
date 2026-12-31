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

const boxSealerIllustration: DisplayVideo = {
  title: 'Automatic Web Sealer with Shrink Tunnel (AI illustration)',
  src: '/videos/machines/automatic-web-sealer-card.mp4',
  poster: '/images/machine-videos/automatic-web-sealer-box-e17a4680.webp',
  source: 'gemini',
  durationSeconds: 10,
  illustration: true,
};

const boxSealerHero: DisplayVideo = {
  ...boxSealerIllustration,
  src: '/videos/machines/automatic-web-sealer-hero.webm',
  poster: '/images/machine-videos/automatic-web-sealer-hero.webp',
};

export const automaticLHref = '/products/automatic-l-sealer-spalst-303';
export const automaticLSlug = 'fully-automatic-l-sealer-with-shrink-tunnel-machine';

export const automaticLPreview: DisplayVideo = {
  title: 'Automatic L Sealer with Shrink Tunnel',
  src: '/videos/machines/automatic-l-sealer.mp4',
  poster: '/images/machine-videos/automatic-l-sealer.webp',
  source: 'supplied',
  durationSeconds: 10,
  illustration: true,
};

const automaticLHero: DisplayVideo = {
  ...automaticLPreview,
  src: '/videos/machines/automatic-l-sealer-hero.webm',
  poster: '/images/machine-videos/automatic-l-sealer-hero.webp',
};

const palletPreview: DisplayVideo = {
  title: 'Pallet Stretch Wrapping Machine',
  src: '/videos/machines/pallet-stretch-wrapping-card.mp4',
  poster: '/images/machine-videos/pallet-stretch-wrapping.webp',
  source: 'supplied',
  durationSeconds: 10,
  illustration: true,
};

const palletHero: DisplayVideo = {
  ...palletPreview,
  src: '/videos/machines/pallet-stretch-wrapping-muted-hero.webm',
  poster: '/images/machine-videos/pallet-stretch-wrapping-hero.webp',
};

export function machineIllustration(slug: string) {
  if (slug === 'pallet-stretch-wrapping') return palletPreview;
  if (slug === automaticLSlug) return automaticLPreview;
  return slug === 'automatic-web-sealer-with-shrink-tunnel-box' ? boxSealerIllustration : undefined;
}

// Only detail pages use the original audio. Card and carousel assets have no audio stream.
const productClips = new Map<string, DisplayVideo>([
  [automaticLSlug, { ...automaticLPreview, src: '/videos/machines/automatic-l-sealer-sound.mp4' }],
  ['automatic-web-sealer-with-shrink-tunnel-box', { ...boxSealerIllustration, src: '/videos/machines/automatic-web-sealer-box-e17a4680.mp4' }],
  ['pallet-stretch-wrapping', { ...palletPreview, src: '/videos/machines/pallet-stretch-wrapping.mp4' }],
]);

export function productIllustration(slug: string) {
  return productClips.get(slug);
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
  if (slug === automaticLSlug && (matchesProduct || detailHref === automaticLHref)) return automaticLHero;
  if (!matchesProduct) return undefined;
  if (slug === 'pallet-stretch-wrapping') return palletHero;
  return slug === 'automatic-web-sealer-with-shrink-tunnel-box' ? boxSealerHero : machineVideo(slug);
}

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
    const published = products.some((p) => p.slug === product.slug);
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
  const originals = configuredSlides.filter((slide) => !firstLinks.has(slide.detailHref)).map((slide) => {
    const product = products.find((item) => slide.detailHref === `/products/${item.slug}`) ?? PRODUCTS.find((item) => item.slug === slide.id);
    return product ? { ...slide, machineSlug: product.slug, modelNo: machineModelIdentifier(product.modelNo), productionSpec: productionSpecification(product.specs), referenceImage: catalogueReferences[product.slug]?.image || product.image } : slide;
  });
  const attaIndex = originals.findIndex((slide) => slide.id === 'featured-atta-packaging-line');
  if (attaIndex > 0) originals.unshift(...originals.splice(attaIndex, 1));

  // Coverage is independent of media approval. Withdrawing a clip must never
  // remove that machine from the owner's manually checked 28-slide collection.
  const existing = new Set([...first, ...originals].map((slide) => slide.detailHref));
  const supplemental = ['shrink-tunnel-machine', 'flexible-roller-conveyor', 'modular-belt-conveyor'];
  const extras = supplemental.map((slug) => products.find((product) => product.slug === slug)).filter((product): product is ProductData => Boolean(product) && !existing.has(`/products/${product!.slug}`)).map((product) => toSlide(product));
  return [...first, ...originals, ...extras].map((slide) => ({ ...slide, referenceImage: heroReferenceImage(slide.id, slide.machineSlug) || slide.referenceImage, imageAlt: ['featured-liquid-filling-line', 'featured-atta-packaging-line'].includes(slide.id) || slide.machineSlug === 'automatic-liquid-filling-line-setup' ? `${slide.title} layout reference; source and configuration unverified` : slide.imageAlt, title: machineHeroTitle(slide.machineSlug || slide.id, slide.title), subtitle: machineHeroSummary(slide.machineSlug || slide.id, slide.subtitle), description: plainCarouselText(slide.description) }));
}
