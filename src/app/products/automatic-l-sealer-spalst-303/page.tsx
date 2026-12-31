import { notFound } from 'next/navigation';
import ProductPageClient from '../[slug]/ProductPageClient';
import { PRODUCTS } from '@/lib/data';
import { listProducts } from '@/lib/cms';
import { automaticLHref, automaticLSlug } from '@/lib/machine-videos';
import { completePageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const metadata = completePageMetadata({
  title: 'Automatic L Sealer with Shrink Tunnel | SPALST-303',
  description: 'Watch the SPALST-303 automatic L sealer and shrink tunnel wrap cartons. Review machine features and request a trial for your pack size.',
  alternates: { canonical: automaticLHref },
});

export default async function AutomaticLSealerPage() {
  const model = PRODUCTS.find(item => item.slug === automaticLSlug);
  if (!model) notFound();
  const products = await listProducts({ publishedOnly: true });
  return <ProductPageClient
    product={{
      ...model,
      category: 'L Sealer with Shrink Tunnel',
      categorySlug: 'l-sealer-with-shrink-tunnel',
      image: '/images/machine-references/spalst-303.png',
    }}
    allProducts={products}
  />;
}
