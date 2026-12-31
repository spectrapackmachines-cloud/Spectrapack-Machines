import { PRODUCTS, type ProductData } from './products';

export const automaticLMarketSlug = 'automatic-l-sealer-spalst-303';
export const sealers = [
  { slug: 'automatic-web-sealer-with-shrink-tunnel-box', title: 'Automatic Web Sealer with Shrink Tunnel', trial: 'For cartons on a continuous conveyor, check pack spacing and film overlap at your target output.' },
  { slug: 'semi-automatic-web-sealer-with-shrink-tunnel', title: 'Semi-Automatic Web Sealer with Shrink Tunnel', trial: 'For manually loaded batches, time the loading cycle and check bundle stability through the tunnel.' },
  { slug: automaticLMarketSlug, title: 'Automatic L-Sealer with Shrink Tunnel', trial: 'For individual retail packs, test film tracking and corner seals at the planned infeed speed.' },
  { slug: 'l-sealer-with-shrink-tunnel-machine', title: 'Semi-Automatic L-Sealer with Shrink Tunnel', trial: 'For short runs, check operator loading, sealing clearance and changeover between pack sizes.' },
];

export function marketProduct(slug: string, published: ProductData[]) {
  const model = slug === automaticLMarketSlug
    ? PRODUCTS.find(item => item.slug === 'fully-automatic-l-sealer-with-shrink-tunnel-machine')
    : published.find(item => item.slug === slug);
  const focus = sealers.find(item => item.slug === slug);
  if (!model || !focus) return model;
  return { ...model, slug, title: focus.title, image: slug === automaticLMarketSlug ? '/images/machine-references/spalst-303.png' : model.image };
}

export function marketCatalogue(products: ProductData[]) {
  const first = sealers.map(item => marketProduct(item.slug, products)).filter((item): item is ProductData => !!item);
  return [...first, ...products.filter(product => !sealers.some(item => item.slug === product.slug))];
}
