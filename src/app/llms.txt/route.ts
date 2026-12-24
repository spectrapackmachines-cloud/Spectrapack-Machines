import { listProducts } from '@/lib/cms';
import { buildMachineReference } from '@/lib/machine-reference';

export const revalidate = 300;

export async function GET() {
  const products = await listProducts({ publishedOnly: true });
  return new Response(buildMachineReference(products), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600',
    },
  });
}
