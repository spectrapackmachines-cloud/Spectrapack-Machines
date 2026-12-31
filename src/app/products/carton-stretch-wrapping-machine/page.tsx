import ProductPageClient from '../[slug]/ProductPageClient';
import { listProducts } from '@/lib/cms';
import { cartonWrapper } from '@/lib/machine-videos';
import { completePageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const metadata = completePageMetadata({
  title: cartonWrapper.title,
  description: cartonWrapper.shortDesc,
  alternates: { canonical: '/products/' + cartonWrapper.slug },
});

export default async function CartonWrappingPage() {
  const products = await listProducts({ publishedOnly: true });
  return <ProductPageClient product={cartonWrapper} allProducts={products} />;
}
