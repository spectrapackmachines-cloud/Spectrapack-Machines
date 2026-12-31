import ProductPageClient from '../[slug]/ProductPageClient';
import { listProducts } from '@/lib/cms';
import { pasteFiller } from '@/lib/machine-videos';
import { completePageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const metadata = completePageMetadata({
  title: pasteFiller.title,
  description: pasteFiller.shortDesc,
  alternates: { canonical: '/products/' + pasteFiller.slug },
});

export default async function PistonPasteFillingPage() {
  const products = await listProducts({ publishedOnly: true });
  return <ProductPageClient product={pasteFiller} allProducts={products} />;
}
