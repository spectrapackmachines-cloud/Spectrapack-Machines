import { completePageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import MachineYouTube, { demosFirst } from '@/components/machines/MachineYouTube';
import MachineMedia from '@/components/machines/MachineMedia';
import { augerFeeder, automaticLHref, automaticLPreview, automaticLSlug, machineIllustration, pasteFiller, volumetricFiller } from '@/lib/machine-videos';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Download, Phone } from 'lucide-react';
import AnimatedSection from '@/components/ui/AnimatedSection';
import GuideInquiryForm from '@/components/forms/GuideInquiryForm';
import { getCategoryShowcase } from '@/lib/categories';
import { getCatalogPath, listCategories, listProducts, type CategoryRecord } from '@/lib/cms';
import { COMPANY_INFO, groupProductsByCategory, type ProductData } from '@/lib/data';
import styles from './page.module.css';

interface Props {
  params: { slug: string };
}

type CategoryEntry = {
  name: string;
  slug: string;
  description: string;
  accent: string;
  image: string;
  sortOrder: number;
  items: ProductData[];
};

const CATEGORY_META_DESCRIPTIONS: Record<string, string> = {
  'automatic-web-sealer-with-shrink-tunnel-bottles':
    'Compare automatic bottle web sealers with shrink tunnels for water and beverage bundles. Discuss bottle sizes, pack patterns, line speed and a quotation.',
  'automatic-web-sealer-with-shrink-tunnel-machines':
    'Compare automatic web sealers with shrink tunnels for boxes and cartons. Review pack sizes, conveyor flow and output, then request a machine quotation.',
  'pallet-stretch-wrapping-machines':
    'Compare pallet stretch wrapping machines for warehouse and dispatch loads. Review pallet sizes, load handling and wrapping needs, then request a quote.',
};

export const dynamic = 'force-dynamic';

const buildCategoryEntries = (
  categories: CategoryRecord[],
  productGroups: Array<{ category: string; slug: string; items: ProductData[] }>,
): CategoryEntry[] => {
  const entries = new Map<string, CategoryEntry>();

  categories.forEach((category, index) => {
    entries.set(category.slug, {
      name: category.name,
      slug: category.slug,
      description: category.description,
      accent: category.accent,
      image: category.image,
      sortOrder: category.sortOrder ?? index,
      items: [],
    });
  });

  productGroups.forEach((group, index) => {
    const fallback = getCategoryShowcase(group.category, group.items);
    const existing = entries.get(group.slug);

    if (existing) {
      existing.items = group.items;
      existing.name = existing.name || group.category;
      existing.description = existing.description || fallback.description;
      existing.accent = existing.accent || fallback.accent;
      existing.image = fallback.image || existing.image;
      return;
    }

    entries.set(group.slug, {
      name: group.category,
      slug: group.slug,
      description: fallback.description,
      accent: fallback.accent,
      image: fallback.image,
      sortOrder: categories.length + index,
      items: group.items,
    });
  });

  for (const product of [pasteFiller, volumetricFiller, augerFeeder]) {
    const category = entries.get(product.categorySlug || product.slug);
    if (category && !category.items.some(item => item.slug === product.slug)) {
      category.items = [...category.items, product];
    }
  }

  return Array.from(entries.values()).sort(
    (left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name),
  );
};

export async function generateStaticParams() {
  const [products, categories] = await Promise.all([
    listProducts({ publishedOnly: true }),
    listCategories({ publishedOnly: true }),
  ]);
  const entries = buildCategoryEntries(categories, groupProductsByCategory(products));

  return entries.map((entry) => ({ slug: entry.slug }));
}

const SEO_TITLE_OVERRIDES: Record<string, string> = {
  'shrink-wrapping-machines': 'Shrink Wrapping Machines for Bottles and Cartons',
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [products, categories] = await Promise.all([
    listProducts({ publishedOnly: true }),
    listCategories({ publishedOnly: true }),
  ]);
  const entries = buildCategoryEntries(categories, groupProductsByCategory(products));
  const category = entries.find((entry) => entry.slug === params.slug);

  if (!category) return {};

  const seoTitle = SEO_TITLE_OVERRIDES[category.slug] || category.name;

  const categoryDescription = CATEGORY_META_DESCRIPTIONS[category.slug]
    || `Compare ${category.name.toLowerCase()} models, specifications and listed applications. Share product dimensions and output needs to discuss a suitable machine configuration and quotation.`;

  return completePageMetadata({
    keywords: [category.name, `${category.name} manufacturer India`, `${category.name} supplier`, ...category.items.slice(0, 5).map(product => product.title)],
    title: seoTitle,
    description: categoryDescription,
    alternates: { canonical: `/products/category/${category.slug}` },
    robots: { index: category.items.length > 0, follow: true },
    openGraph: {
      title: `${seoTitle} | Spectra Pack Machines`,
      description: categoryDescription,
      url: `/products/category/${category.slug}`,
      type: 'website',
      locale: 'en_IN',
      siteName: COMPANY_INFO.name,
      images: category.image ? [{ url: category.image, alt: category.name }] : [],
    },
    twitter: {
      card: 'summary_large_image',
      title: seoTitle,
      description: categoryDescription,
      images: category.image ? [category.image] : [],
    },
  });
}

export default async function ProductCategoryPage({ params }: Props) {
  const [products, categories, catalogPath] = await Promise.all([
    listProducts({ publishedOnly: true }),
    listCategories({ publishedOnly: true }),
    getCatalogPath(),
  ]);

  const categoryEntries = buildCategoryEntries(categories, groupProductsByCategory(products));
  const activeCategory = categoryEntries.find((entry) => entry.slug === params.slug);

  if (!activeCategory) notFound();

  const otherGroups = categoryEntries
    .filter((entry) => entry.slug !== params.slug)
    .slice(0, 4);
  const primaryPhone = COMPANY_INFO.phone[0].replace(/\s+/g, '');
  const orderedProducts = demosFirst(activeCategory.items, product => product.slug);
  const categoryUrl = `${COMPANY_INFO.website}/products/category/${activeCategory.slug}`;
  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      '@id': `${categoryUrl}#webpage`,
      name: activeCategory.name,
      description: activeCategory.description,
      url: categoryUrl,
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: orderedProducts.map((product, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: product.title,
          url: `${COMPANY_INFO.website}/products/${product.slug}`,
        })),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: COMPANY_INFO.website },
        { '@type': 'ListItem', position: 2, name: 'Machine Categories', item: `${COMPANY_INFO.website}/#products` },
        { '@type': 'ListItem', position: 3, name: activeCategory.name, item: categoryUrl },
      ],
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <section className={styles.hero}>
        <div className="container">
          <AnimatedSection>
            <div className={styles.breadcrumb}>
              <Link href="/">Home</Link> / <Link href="/#products">Categories</Link> /{' '}
              <span>{activeCategory.name}</span>
            </div>

            <div className={styles.heroContent}>
              <div className={styles.heroCopy}>
                <span className="section-label">{activeCategory.accent}</span>
                <h1 className={styles.heroTitle}>{activeCategory.name}</h1>
                <p className={styles.heroDesc}>{activeCategory.description}</p>

                <div className={styles.heroMeta}>
                  <div className={styles.metaCard}>
                    <strong>{activeCategory.items.length}</strong>
                    <span>
                      {activeCategory.items.length === 1
                        ? 'Machine in this category'
                        : 'Machines in this category'}
                    </span>
                  </div>
                  <div className={styles.metaCard}>
                    <strong>Made in India</strong>
                    <span>Factory-backed supply from the Mumbai region</span>
                  </div>
                </div>

                <div className={styles.heroActions}>
                  <Link href="#inquiry" className="btn btn-accent btn-lg">
                    Enquire for This Category <ArrowRight size={16} />
                  </Link>
                  <a href={`tel:${primaryPhone}`} className="btn btn-outline btn-lg">
                    <Phone size={16} />
                    Call Our Team
                  </a>
                  <a
                    href={catalogPath}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-white btn-lg"
                  >
                    <Download size={16} />
                    Download Catalog
                  </a>
                </div>
              </div>

              <div className={styles.heroVisual}>
                <div className={styles.heroImageCard}>
                  {activeCategory.image ? (
                    <Image
                      src={activeCategory.image}
                      alt={activeCategory.name}
                      fill
                      className={styles.heroImage}
                      sizes="(max-width: 768px) 100vw, 42vw"
                      priority
                    />
                  ) : (
                    <div className={styles.imagePlaceholder}>Image managed from admin</div>
                  )}
                </div>
              </div>
            </div>
          </AnimatedSection>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <AnimatedSection>
            <div className={styles.sectionIntro}>
              <span className="section-label">Machine Range</span>
              <h2 className="section-title">Explore {activeCategory.name}</h2>
              <p className="section-subtitle" style={{ margin: '0 auto' }}>
                Open any machine to view full specifications, applications, and enquiry details.
              </p>
            </div>
          </AnimatedSection>

          {activeCategory.items.length === 0 ? (
            <div className={styles.emptyState}>
              Machines have not been published in this category yet. Add products from the admin panel and
              they will appear here automatically.
            </div>
          ) : (
            <div className={styles.productGrid}>
              {activeCategory.slug === 'l-sealer-with-shrink-tunnel' &&
                !activeCategory.items.some(item => machineIllustration(item.slug) === automaticLPreview) && (
                  <article className={styles.productCard}>
                    <MachineMedia title={automaticLPreview.title} image="/images/machine-references/spalst-303.png" video={automaticLPreview} autoPlay />
                    <div className={styles.productInfo}>
                      <span className={styles.productModel}>SPALST-303</span>
                      <h3 className={styles.productName}>{automaticLPreview.title}</h3>
                      <p className={styles.productDesc}>Automatically seals film around each pack before it enters the shrink tunnel.</p>
                      <MachineYouTube slug={automaticLSlug} title={automaticLPreview.title} />
                      <Link href={automaticLHref} className={styles.productLink}>
                        View Details <ArrowRight size={14} />
                      </Link>
                    </div>
                  </article>
                )}
              {orderedProducts.map((product, index) => {
                const illustration = machineIllustration(product.slug);
                return (
                  <AnimatedSection key={product.slug} delay={index * 0.05}>
                    <div className={styles.productCard}>
                      {illustration ? (
                        <MachineMedia title={product.title} image={product.image} video={illustration} autoPlay />
                        ) : null}
                          <Link href={`/products/${product.slug}`}>
                          {!illustration && (
                          <div className={styles.productImageWrap}>
                            {product.image ? (
                              <Image
                                src={product.image}
                                alt={product.imageAlt}
                                fill
                                className={styles.productImage}
                                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                              />
                            ) : (
                              <div className={styles.imagePlaceholder}>Image managed from admin</div>
                          )}
                          <div className={styles.productCategory}>{product.category}</div>
                        </div>
                        )}
                        <div className={styles.productInfo}>
                          {product.modelNo && <span className={styles.productModel}>{product.modelNo}</span>}
                          <h3 className={styles.productName}>{product.title}</h3>
                          <p className={styles.productDesc}>{product.shortDesc}</p>
                          <span className={styles.productLink}>
                            View Details <ArrowRight size={14} />
                          </span>
                      </div>
                      </Link>
                      <div className={styles.demoRow}>
                        <MachineYouTube slug={product.slug} title={product.title} />
                      </div>
                    </div>
                  </AnimatedSection>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="section section-alt" aria-labelledby="category-selection-heading">
        <div className="container">
          <h2 id="category-selection-heading">Choosing {activeCategory.name}</h2>
          <div className="seo-guide-grid">
            <article className="seo-guide-card"><h3>Which model fits my production?</h3><p>Compare the published specifications above with your product dimensions, packaging material and required output per hour. Include the smallest and largest pack you run, plus any conveyor or existing line connections, when requesting a recommendation.</p></article>
            <article className="seo-guide-card"><h3>What determines the machine price?</h3><p>The quotation depends on the selected model, automation level, pack format and required options. Ask for an itemised quotation covering the machine, applicable taxes, transport and installation scope. Confirm suitability with your own product samples before ordering.</p></article>
            <article className="seo-guide-card"><h3>Can you supply to my location?</h3><p>Share your delivery city and PIN code so the team can confirm freight, site requirements and support arrangements. Supply is coordinated from the Mumbai region; delivery timing and on-site service scope need confirmation for your destination.</p><Link href="/packaging-machines">Explore location planning</Link></article>
          </div>
        </div>
      </section>
      <GuideInquiryForm guideSlug={activeCategory.slug} guideTitle={activeCategory.name} source="category-page" />

      {otherGroups.length > 0 ? (
        <section className="section section-alt">
          <div className="container">
            <AnimatedSection>
              <div className={styles.sectionIntro}>
                <span className="section-label">Other Categories</span>
                <h2 className="section-title">More Machine Families</h2>
              </div>
            </AnimatedSection>

            <div className={styles.categoryGrid}>
              {otherGroups.map((group, index) => (
                <AnimatedSection key={group.slug} delay={index * 0.06}>
                  <Link
                    href={`/products/category/${group.slug}`}
                    className={styles.categoryCard}
                  >
                    <div className={styles.categoryThumb}>
                      {group.image ? (
                        <Image
                          src={group.image}
                          alt={group.name}
                          fill
                          className={styles.categoryImage}
                          sizes="(max-width: 768px) 100vw, 25vw"
                        />
                      ) : (
                        <div className={styles.imagePlaceholder}>Image managed from admin</div>
                      )}
                    </div>
                    <span className={styles.categoryEyebrow}>{group.accent}</span>
                    <h3>{group.name}</h3>
                    <p>{group.description}</p>
                    <span className={styles.categoryLink}>
                      View Category <ArrowRight size={14} />
                    </span>
                  </Link>
                </AnimatedSection>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
