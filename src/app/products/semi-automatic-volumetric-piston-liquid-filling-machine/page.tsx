import ProductPageClient from '../[slug]/ProductPageClient';
import { listProducts } from '@/lib/cms';
import { volumetricFiller } from '@/lib/machine-videos';
import { completePageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const metadata = completePageMetadata({
  title: volumetricFiller.title,
  description: volumetricFiller.shortDesc,
  alternates: { canonical: '/products/' + volumetricFiller.slug },
});

export default async function VolumetricFillingPage() {
  const products = await listProducts({ publishedOnly: true });
  return <ProductPageClient product={volumetricFiller} allProducts={products} />;
}
