import ProductPageClient from '../[slug]/ProductPageClient';
import { listProducts } from '@/lib/cms';
import { augerFeeder } from '@/lib/machine-videos';
import { completePageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const metadata = completePageMetadata({
  title: augerFeeder.title,
  description: augerFeeder.shortDesc,
  alternates: { canonical: '/products/' + augerFeeder.slug },
});

export default async function AugerFeederPage() {
  const products = await listProducts({ publishedOnly: true });
  return <ProductPageClient product={augerFeeder} allProducts={products} />;
}
