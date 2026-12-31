import Link from 'next/link';
import { sealers } from '@/lib/sealer-markets';

export default function SealerComparison({ market, city }: { market: string; city?: string }) {
  return (
    <section className="section section-alt">
      <div className="container">
        <h2>Compare shrink tunnel machines for {market}</h2>
        <p>Start with the pack format, then choose manual loading or an automatic infeed. Ask for a trial with your smallest and largest packs.</p>
        <div className="seo-guide-grid">
          {sealers.map(item => (
            <article className="seo-guide-card" key={item.slug}>
              <h3><Link href={'/' + (city || 'products') + '/' + item.slug}>{item.title}</Link></h3>
              <p>{item.trial}</p>
            </article>
          ))}
        </div>
        <p>Wrapping water bottles? <Link href="/products/automatic-web-sealer-with-shrink-tunnel-bottles">Compare the automatic bottle bundle configuration</Link>.</p>
      </div>
    </section>
  );
}
