import Link from 'next/link';
import Image from 'next/image';
import { listPublicBlogs } from '@/lib/public-blogs';
import SolutionLinks from '@/components/solutions/SolutionLinks';
import { blogsForProduct } from '@/lib/content-links';
import { completePageMetadata, machineSearchKeywords } from '@/lib/seo';
import type { Metadata } from 'next';
import { getProductBySlug, listProducts, listServices } from '@/lib/cms';
import { notFound, permanentRedirect } from 'next/navigation';
import ProductPageClient from './ProductPageClient';
import { COMPANY_INFO } from '@/lib/data';
import { categoryToSlug } from '@/lib/categories';
import { buildAbsoluteSeoTitle } from '@/lib/seo';
import { machineBuyingGuide } from '@/lib/machine-buying-guide';
import { MODEL_GUIDE_PROFILES, modelGuideHref } from '@/lib/model-guides';
import { machineProductDescription, machineProductModifiedAt, plainProductText } from '@/lib/machine-product-seo';
import { machineResources } from '@/lib/machine-resources';
import { machinePriceGuidance, machinePriceOffers, formatMachinePrice, machinePriceSummary } from '@/lib/machine-price-guidance';
import styles from './page.module.css';
import MachineOperation from '@/components/machines/MachineOperation';
import { machineOperation } from '@/lib/machine-operation';
import { machineVideo, machineVideoSchema, machineVideoMimeType } from '@/lib/machine-videos';
import { machineModelIdentifier } from '@/lib/machine-experience';

interface Props {
  params: { slug: string };
}

export const dynamic = 'force-dynamic';

export async function generateStaticParams() {
  const products = await listProducts({ publishedOnly: true });
  return products.map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProductBySlug(params.slug, { publishedOnly: true });
  if (!product) return {};
  const description = machineProductDescription(product);
  const video = machineVideo(product.slug);
  return completePageMetadata({
    title: { absolute: buildAbsoluteSeoTitle(product.seoTitle, product.title) },
    description,
    keywords: [...machineSearchKeywords(product.title, product.category), product.modelNo].filter(Boolean),
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: {
      title: `${product.title} | Spectra Pack Machines`,
      description,
      url: `/products/${product.slug}`,
      type: 'website',
      locale: 'en_IN',
      siteName: COMPANY_INFO.name,
      images: product.image ? [{ url: product.image, alt: product.imageAlt || product.title }] : [],
      videos: video ? [{ url: new URL(video.src, COMPANY_INFO.website).href, type: machineVideoMimeType(video) }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: product.title,
      description,
      images: product.image ? [product.image] : [],
    },
  });
}

export default async function ProductPage({ params }: Props) {
  const [product, products, publicBlogs, services] = await Promise.all([
    getProductBySlug(params.slug, { publishedOnly: true }),
    listProducts({ publishedOnly: true }),
    listPublicBlogs(),
    listServices({ publishedOnly: true }),
  ]);
  if (!product) notFound();
  if (params.slug !== product.slug) permanentRedirect(`/products/${product.slug}`);
  const buyingGuide = machineBuyingGuide(product);
  const resources = machineResources(product);
  const description = machineProductDescription(product);
  const modifiedAt = machineProductModifiedAt(product.slug, product.updatedAt || product.createdAt);
  const pricing = machinePriceGuidance(product.slug);
  const machineGuides = blogsForProduct(publicBlogs, product, products).slice(0, 4);
  const categorySlug = product.categorySlug || categoryToSlug(product.category);
  const productUrl = `${COMPANY_INFO.website}/products/${product.slug}`;
  const video = machineVideo(product.slug);
  const videoSchema = machineVideoSchema(product.slug, COMPANY_INFO.website);

  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      '@id': productUrl,
      url: productUrl,
      name: product.title,
      description,
      inLanguage: 'en-IN',
      dateModified: modifiedAt.toISOString(),
      mainEntity: { '@id': `${productUrl}#product` },
      breadcrumb: { '@id': `${productUrl}#breadcrumb` },
      publisher: { '@id': `${COMPANY_INFO.website}/#organization` },
      relatedLink: resources.map(resource => resource.url),
      video: videoSchema ? { '@id': videoSchema['@id'] } : undefined,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      '@id': `${productUrl}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: COMPANY_INFO.website },
        {
          '@type': 'ListItem',
          position: 2,
          name: product.category,
          item: `${COMPANY_INFO.website}/products/category/${categorySlug}`,
        },
        { '@type': 'ListItem', position: 3, name: product.title, item: productUrl },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      '@id': `${productUrl}#product`,
      name: product.title,
      description: plainProductText(product.shortDesc),
      image: product.image ? new URL(product.image, COMPANY_INFO.website).href : undefined,
      sku: machineModelIdentifier(product.modelNo),
      model: machineModelIdentifier(product.modelNo),
      url: productUrl,
      mainEntityOfPage: { '@type': 'WebPage', '@id': productUrl },
      offers: machinePriceOffers(pricing, productUrl),
      category: product.category,
      additionalProperty: Object.entries(product.specs)
        .filter(([, value]) => value.trim() && !/\bconfirm\b/i.test(value))
        .map(([name, value]) => ({ '@type': 'PropertyValue', name, value: plainProductText(value) })),
      brand: { '@type': 'Brand', name: COMPANY_INFO.name },
      manufacturer: { '@type': 'Organization', '@id': `${COMPANY_INFO.website}/#organization`, name: COMPANY_INFO.name, url: COMPANY_INFO.website },
    },
    ...(videoSchema ? [videoSchema] : []),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }} />
      <ProductPageClient
        product={product}
        allProducts={products}
        pricing={pricing}
        video={video}
        operationContent={machineOperation(product.slug) ? <MachineOperation slug={product.slug} title={product.title} /> : undefined}
      />
      <SolutionLinks productSlug={product.slug} />
      <section id="machine-buying-guide" className="section section-alt" aria-labelledby="machine-buying-heading"><div className="container">
        <h2 id="machine-buying-heading">{product.title}: price and selection guide</h2>
        {pricing && <div>
          <h3>{pricing.scope === 'components' ? 'Component guide prices' : 'Indicative price'}</h3>
          {pricing.scope !== 'components' && <p><strong>{machinePriceSummary(pricing)}</strong></p>}
          {pricing.scope === 'components' && <ul>{pricing.items.map(item => <li key={item.label}>{item.label}: <strong>{formatMachinePrice(item.amount)} per {item.unit}</strong></li>)}</ul>}
          <p>{pricing.note}</p>
          <p>Confirm GST, freight, installation, training, options and quote validity in the written offer.</p>
        </div>}
        {buyingGuide.overview && <p>{buyingGuide.overview}</p>}
        {MODEL_GUIDE_PROFILES[product.slug] && <nav aria-label="Detailed machine guides"><p>
          <Link href={modelGuideHref(product.slug, 'buying-guide')}>Model buying guide and quotation checklist</Link> · <Link href={modelGuideHref(product.slug, 'trial-checklist')}>Sample trial and acceptance checklist</Link>
        </p></nav>}
        <p>{buyingGuide.price}</p>
        <div className="seo-guide-grid">
          <article id="machine-requirements" className="seo-guide-card"><h3>Dimensions, utilities and installation requirements</h3>
            <ul>{buyingGuide.checks.map(check => <li key={check}>{check}</li>)}</ul>
            <p>Request the model drawing with overall length, width, height, working clearances, rated voltage and connected load. Include the air pressure and flow where the selected equipment needs compressed air.</p>
          </article>
          <article className="seo-guide-card"><h3>How should you test this machine?</h3><p>{buyingGuide.trial}</p></article>
          <article className="seo-guide-card"><h3>What changes the machine price?</h3>
            <ul>{buyingGuide.priceFactors.map(factor => <li key={factor}>{factor}</li>)}</ul>
            <p>Ask for a written quotation separating the machine, optional equipment, GST, freight, installation and training, together with delivery and warranty terms.</p>
            <Link href={`/products/category/${categorySlug}`}>Compare {product.category.toLowerCase()}</Link>
          </article>
        </div>
        <p><Link href="/machines">Browse all machine models and specifications</Link> · <a href="#product-enquiry">Request a machine quotation</a></p>
        <p>Product guidance updated <time dateTime={modifiedAt.toISOString()}>{modifiedAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })}</time>.</p>
      </div></section>
      <section id="packaging-resources" className="section" aria-labelledby="packaging-resources-heading"><div className="container">
        <h2 id="packaging-resources-heading">Packaging references for {product.title}</h2>
        <p>Explore the materials, processes and testing topics relevant to this machine.</p>
        <ul className={styles.resourceList}>
          {resources.map(resource => <li key={resource.url}>
            <a href={resource.url} target="_blank" rel="noopener noreferrer">
              {resource.title}<span className={styles.resourceNewTab}> (opens in a new tab)</span>
            </a>
            <p>{resource.description} <span className={styles.resourcePublisher}>{resource.publisher}</span></p>
          </li>)}
        </ul>
      </div></section>
      <section className="section" aria-labelledby="machine-services-heading"><div className="container">
        <h2 id="machine-services-heading">Services for {product.title}</h2>
        <div className="seo-guide-grid">{services.map(service => <Link key={service.slug} href={'/services/' + service.slug} className="seo-guide-card"><h3>{service.title}</h3><p>{service.description}</p></Link>)}</div>
      </div></section>
      {machineGuides.length > 0 && (
        <section className="section section-alt" aria-labelledby="machine-guides-heading">
          <div className="container">
            <h2 id="machine-guides-heading">Buying and operating guides for {product.title}</h2>
            <div className="seo-guide-grid">
              {machineGuides.map(guide => (
                <Link key={guide.slug} href={'/blog/' + guide.slug} className="seo-guide-card">
                  <Image src={guide.image} alt={guide.title} width={480} height={300} sizes="(max-width: 700px) 100vw, 33vw" />
                  <h3>{guide.title}</h3><p>{guide.excerpt}</p><span>Read guide →</span>
                </Link>
              ))}
            </div>
            <p><Link href="/packaging-machines">Explore machine supply and service planning across India</Link></p>
          </div>
        </section>
      )}
    </>
  );
}
