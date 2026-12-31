'use client';

import Image from 'next/image';
import { useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { categoryToSlug } from '@/lib/categories';
import { ProductData, COMPANY_INFO } from '@/lib/data';
import SpamShieldFields from '@/components/forms/SpamShieldFields';
import AnimatedSection from '@/components/ui/AnimatedSection';
import { createSpamShieldPayload } from '@/lib/spam-shield';
import { getAttributionPayload } from '@/lib/attribution';
import { trackAnalyticsEvent } from '@/lib/analytics';
import { CheckCircle, ChevronDown, ArrowRight, Phone } from 'lucide-react';
import toast from 'react-hot-toast';
import styles from './page.module.css';
import { machinePriceSummary, type MachinePriceGuidance } from '@/lib/machine-price-guidance';
import MachineYouTube, { demosFirst } from '@/components/machines/MachineYouTube';
import MachineMedia from '@/components/machines/MachineMedia';
import { automaticLHref, automaticLSlug, productIllustration, type MachineVideo } from '@/lib/machine-videos';

function renderDescription(text: string) {
  return text.split(/(\*\*[^*\n]+\*\*)/g).map((part, index) => (
    part.startsWith('**') && part.endsWith('**')
      ? <strong key={index}>{part.slice(2, -2)}</strong>
      : part
  ));
}

export default function ProductPageClient({
  product,
  allProducts,
  pricing,
  video,
  operationContent,
}: {
  product: ProductData;
  allProducts: ProductData[];
  pricing?: MachinePriceGuidance;
  video?: MachineVideo;
  operationContent?: ReactNode;
}) {
  const illustration = productIllustration(product.slug);
  const categoryHref = product.slug === 'carton-stretch-wrapping-machine' ? '/products' : `/products/category/${product.categorySlug || categoryToSlug(product.category)}`;
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    productToPack: '',
    productWidth: '',
    productHeight: '',
    productDepth: '',
    dimensionsUnit: 'mm',
    requiredOutput: '',
    deliveryLocation: '',
    purchaseTimeline: '',
    message: `I'm interested in ${product.title}. Please share pricing details.`,
  });
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [spamShield, setSpamShield] = useState(createSpamShieldPayload);
  const formStartedTracked = useRef(false);

  const relatedProducts = allProducts.filter(p => p.slug !== product.slug && p.category === product.category).slice(0, 3);
  if (relatedProducts.length === 0) {
    relatedProducts.push(...allProducts.filter(p => p.slug !== product.slug).slice(0, 3));
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    trackAnalyticsEvent('quotation_form_submitted', { surface: 'product-page', metadata: { product_slug: product.slug } });
    setLoading(true);
    try {
      const qualifiedMessage = [
        `Machine interest: ${product.title}`,
        form.productToPack.trim() ? `Product to pack: ${form.productToPack.trim()}` : '',
        form.productWidth ? `Product width: ${form.productWidth} ${form.dimensionsUnit}` : '',
        form.productHeight ? `Product height: ${form.productHeight} ${form.dimensionsUnit}` : '',
        form.productDepth ? `Product length/depth: ${form.productDepth} ${form.dimensionsUnit}` : '',
        form.requiredOutput.trim() ? `Required output: ${form.requiredOutput.trim()}` : '',
        form.deliveryLocation.trim() ? `Delivery location: ${form.deliveryLocation.trim()}` : '',
        form.purchaseTimeline ? `Purchase timeline: ${form.purchaseTimeline}` : '',
        form.message.trim() ? `Additional requirement: ${form.message.trim()}` : '',
        `Landing page: ${product.slug === automaticLSlug ? automaticLHref : '/products/' + product.slug}`,
      ].filter(Boolean).join('\n');
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          phone: form.phone,
          company: form.company,
          message: qualifiedMessage,
          source: `product-${product.slug}`,
          machineInterest: product.title,
          productSlug: product.slug,
          categorySlug: product.categorySlug || categoryToSlug(product.category),
          attribution: getAttributionPayload(),
          website: spamShield.website,
          formStartedAt: spamShield.formStartedAt,
          turnstileToken: spamShield.turnstileToken,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        trackAnalyticsEvent('quotation_form_success', { surface: 'product-page', metadata: { product_slug: product.slug } });
        const recordId = typeof data?.id === 'string' ? data.id.trim() : '';
        if (recordId) {
          trackAnalyticsEvent('generate_lead', {
            surface: 'product-page',
            metadata: {
              record_id: recordId,
              lead_source: `product-${product.slug}`,
              product_slug: product.slug,
              category_slug: product.categorySlug || categoryToSlug(product.category),
              email_sent: Boolean(data?.emailSent),
              owner_email_sent: Boolean(data?.ownerEmailSent),
            },
          });
        }
        setSent(true);
        setSpamShield(createSpamShieldPayload());
        toast.success('Enquiry sent! We\'ll contact you soon.');
      }
      else {
        trackAnalyticsEvent('quotation_form_error', { surface: 'product-page', metadata: { product_slug: product.slug } });
        toast.error(typeof data?.error === 'string' ? data.error : 'Something went wrong.');
      }
    } catch {
      trackAnalyticsEvent('quotation_form_error', { surface: 'product-page', metadata: { product_slug: product.slug } });
      toast.error('Network error.');
    }
    setLoading(false);
  };

  return (
    <>
      {/* Breadcrumb + Hero */}
      <section className={styles.hero}>
        <div className="container">
          <AnimatedSection initialVisible>
            <div className={styles.breadcrumb}>
              <Link href="/">Home</Link> / <Link href={categoryHref}>{product.category}</Link> / <span>{product.title}</span>
            </div>
            <div className={styles.heroContent}>
              <div className={styles.heroText}>
                <div className={styles.heroBadges}>
                  <span className="badge badge-primary">{product.category}</span>
                  {product.modelNo && <span className={styles.modelTag}>{product.modelNo}</span>}
                </div>
                <h1 className={styles.heroTitle}>{product.title}</h1>
                <p className={styles.heroLead}>{product.shortDesc}</p>
              </div>
              <div className={illustration ? `${styles.heroImage} ${styles.videoShowcase}` : styles.heroImage}>
                <MachineMedia title={product.title} image={product.image} imageAlt={product.imageAlt} video={illustration ?? video} priority autoPlay sound={Boolean(illustration)} />
                {!illustration && product.slug === 'semi-automatic-web-sealer-with-shrink-tunnel' && <p style={{ fontSize: '.8125rem', lineHeight: 1.6, color: 'var(--text-secondary)', marginTop: '.75rem' }}>The <a href="/catalog/spectra-pack-machines-catalog.pdf#page=3">page 3 catalogue configuration ({product.modelNo})</a> differs visually from this product-reference photo. Confirm the exact sealer, tunnel and included assembly in the quotation; the two configurations are not verified as identical.</p>}
              </div>
              <div className={styles.heroText}>
                <p className={styles.heroDesc}>{renderDescription(product.description)}</p>
                {pricing && <div className={styles.priceSummary}>
                  <strong>{machinePriceSummary(pricing)}</strong>
                  <span>{pricing.scope === 'components' ? 'See separate station guide prices and complete-system scope below.' : 'Indicative price. Confirm the selected configuration and charges in the quotation.'}</span>
                </div>}
                <nav className={styles.detailLinks} aria-label="Product information">
                  {operationContent && <a href="#machine-operation">How it works</a>}
                  <a href="#technical-specifications">Technical specifications</a>
                  <a href="#machine-requirements">Installation requirements</a>
                  <a href="#machine-buying-guide">Price guide</a>
                  <a href="#product-enquiry">Request quotation</a>
                </nav>
                <div className={styles.heroActions}>
                  <MachineYouTube slug={product.slug} title={product.title} />
                  <a href={`https://wa.me/${COMPANY_INFO.whatsapp}?text=${encodeURIComponent(`Hi, I'm interested in ${product.title}. Please share details.`)}`}
                    className="btn btn-accent btn-lg" target="_blank" rel="noopener noreferrer"
                    onClick={() => trackAnalyticsEvent('whatsapp_enquiry_clicked', { surface: 'product-page', metadata: { product_slug: product.slug } })}>
                    Get Quote on WhatsApp
                  </a>
                  <Link href="/schedule-meeting" className="btn btn-outline btn-lg">
                    Schedule Demo
                  </Link>
                </div>
              </div>
            </div>
          </AnimatedSection>
        </div>
      </section>

      {operationContent}

      {/* Features */}
      <section className="section">
        <div className="container">
          <AnimatedSection>
            <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
              <span className="section-label">Key Features</span>
              <h2 className="section-title">Why Choose This Machine</h2>
            </div>
          </AnimatedSection>
          <div className={styles.featuresGrid}>
            {product.features.map((f, i) => (
              <AnimatedSection key={i} delay={i * 0.05}>
                <div className={styles.featureItem}>
                  <CheckCircle size={20} className={styles.featureCheck} />
                  <span>{f}</span>
                </div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>

      {/* Specs */}
      <section id="technical-specifications" className="section section-alt">
        <div className="container">
          <AnimatedSection>
            <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
              <span className="section-label">Specifications</span>
              <h2 className="section-title">Technical Details</h2>
            </div>
          </AnimatedSection>
          <AnimatedSection>
            {Object.entries(product.specs).length > 0 ? (
              <dl className={styles.specsTable}>
                {Object.entries(product.specs).map(([key, value]) => (
                  <div key={key} className={styles.specRow}>
                    <dt className={styles.specKey}>{key}</dt>
                    <dd className={styles.specVal}>{value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <div className={styles.specsEmpty}>
                <h3>Configuration-specific technical details</h3>
                <p>Capacity, dimensions, power requirements, and options depend on the product, pack size, and line layout. Share your requirements to receive a model-specific specification sheet.</p>
                <Link href="/contact" className="btn btn-primary">Request Technical Details <ArrowRight size={16} /></Link>
              </div>
            )}
          </AnimatedSection>
        </div>
      </section>

      {/* FAQs */}
      {product.faqs.length > 0 && (
        <section className="section">
          <div className="container">
            <AnimatedSection>
              <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
                <span className="section-label">FAQ</span>
                <h2 className="section-title">Common Questions</h2>
              </div>
            </AnimatedSection>
            <div className={styles.faqList}>
              {product.faqs.map((faq, i) => (
                <AnimatedSection key={i} delay={i * 0.05} initialVisible>
                  <details className={styles.faqItem}>
                    <summary className={styles.faqQ}>
                      <span>{faq.q}</span>
                      <ChevronDown size={20} aria-hidden="true" />
                    </summary>
                    <div className={styles.faqA}>{faq.a}</div>
                  </details>
                </AnimatedSection>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Enquiry Form */}
      <section id="product-enquiry" className="section section-dark">
        <div className="container">
          <div className={styles.enquiryGrid}>
            <AnimatedSection direction="left">
              <span className="section-label" style={{ color: 'var(--accent)' }}>Get a Quote</span>
              <h2 className="section-title">Interested in {product.title}?</h2>
              <p style={{ color: '#94a3b8', lineHeight: 1.8, marginBottom: '1.5rem' }}>
                Share your product and production requirements. Our team will review the details and confirm a suitable machine configuration before preparing a quotation.
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: '#94a3b8' }}>
                <Phone size={18} color="var(--accent)" />
                <span>Or call us directly: <a href={`tel:${COMPANY_INFO.phone[0]}`} style={{ color: 'var(--accent)' }} onClick={() => trackAnalyticsEvent('call_enquiry_clicked', { surface: 'product-page', metadata: { product_slug: product.slug } })}>{COMPANY_INFO.phone[0]}</a></span>
              </div>
            </AnimatedSection>

            <AnimatedSection direction="right">
              {sent ? (
                <div className={styles.sentMsg}>
                  <CheckCircle size={48} color="var(--success)" />
                  <h3 style={{ color: '#fff' }}>Thank You!</h3>
                  <p style={{ color: '#94a3b8' }}>Your requirements have been received. Our team will review the requested configuration and follow up about the quotation.</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className={styles.enquiryForm} onFocus={() => {
                  if (!formStartedTracked.current) {
                    formStartedTracked.current = true;
                    trackAnalyticsEvent('quotation_form_started', { surface: 'product-page', metadata: { product_slug: product.slug } });
                  }
                }}>
                  <SpamShieldFields
                    honeypotValue={spamShield.website}
                    formStartedAt={spamShield.formStartedAt}
                    turnstileToken={spamShield.turnstileToken}
                    onHoneypotChange={(value) =>
                      setSpamShield((current) => ({ ...current, website: value }))
                    }
                    onTurnstileTokenChange={(value) =>
                      setSpamShield((current) => ({ ...current, turnstileToken: value }))
                    }
                  />
                  <input type="text" className="form-input" placeholder="Your Name *" required value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  <div className={styles.formRow}>
                    <input type="email" className="form-input" placeholder="Email *" required value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })} />
                    <input type="tel" className="form-input" placeholder="Phone *" required value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  </div>
                  <input type="text" className="form-input" placeholder="Company Name" value={form.company}
                    onChange={(e) => setForm({ ...form, company: e.target.value })} />
                  <div className={styles.formRow}>
                    <input type="text" className="form-input" placeholder="Product to pack *" required value={form.productToPack}
                      onChange={(e) => setForm({ ...form, productToPack: e.target.value })} />
                    <input type="text" className="form-input" placeholder="Required output (e.g. 20 packs/min)" value={form.requiredOutput}
                      onChange={(e) => setForm({ ...form, requiredOutput: e.target.value })} />
                  </div>
                  <p className={styles.formHint}>Product dimensions (if known)</p>
                  <div className={styles.formRow}>
                    <input type="number" min="0" step="any" inputMode="decimal" className="form-input" aria-label="Product width" placeholder="Width" value={form.productWidth}
                      onChange={(e) => setForm({ ...form, productWidth: e.target.value })} />
                    <input type="number" min="0" step="any" inputMode="decimal" className="form-input" aria-label="Product height" placeholder="Height" value={form.productHeight}
                      onChange={(e) => setForm({ ...form, productHeight: e.target.value })} />
                    <input type="number" min="0" step="any" inputMode="decimal" className="form-input" aria-label="Product length or depth" placeholder="Length / depth" value={form.productDepth}
                      onChange={(e) => setForm({ ...form, productDepth: e.target.value })} />
                    <select className="form-input" aria-label="Product dimension unit" value={form.dimensionsUnit}
                      onChange={(e) => setForm({ ...form, dimensionsUnit: e.target.value })}>
                      <option value="mm">mm</option><option value="cm">cm</option><option value="in">inches</option>
                    </select>
                  </div>
                  <div className={styles.formRow}>
                    <input type="text" className="form-input" placeholder="Delivery city & state *" required value={form.deliveryLocation}
                      onChange={(e) => setForm({ ...form, deliveryLocation: e.target.value })} />
                    <select className="form-input" value={form.purchaseTimeline}
                      onChange={(e) => setForm({ ...form, purchaseTimeline: e.target.value })}>
                      <option value="">Purchase timeline</option>
                      <option value="Immediately">Immediately</option>
                      <option value="Within 1 month">Within 1 month</option>
                      <option value="Within 1-3 months">Within 1–3 months</option>
                      <option value="Researching options">Researching options</option>
                    </select>
                  </div>
                  <textarea className="form-input form-textarea" placeholder="Your Message" value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })} />
                  <p className={styles.formHint}>Dimensions help the team assess fit. If you do not have them yet, submit the enquiry and discuss them during technical review. Contact details are used to respond to this enquiry under our <Link href="/privacy-policy">Privacy Policy</Link>.</p>
                  <button type="submit" className="btn btn-accent btn-lg" disabled={loading} style={{ width: '100%' }}>
                    {loading ? 'Sending...' : 'Send Enquiry'}
                  </button>
                </form>
              )}
            </AnimatedSection>
          </div>
        </div>
      </section>

      {/* Related Products */}
      <section className="section">
        <div className="container">
          <AnimatedSection>
            <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
              <span className="section-label">More Machines</span>
              <h2 className="section-title">Related Products</h2>
            </div>
          </AnimatedSection>
          <div className={styles.relatedGrid}>
            {demosFirst(relatedProducts, item => item.slug).map((rp, i) => (
              <AnimatedSection key={rp.slug} delay={i * 0.1}>
                <Link href={`/products/${rp.slug}`} className={styles.relatedCard}>
                  <div className={styles.relatedImage}>
                    {rp.image ? (
                      <Image
                        src={rp.image}
                        alt={rp.imageAlt}
                        fill
                        className={styles.relatedThumb}
                        sizes="(max-width: 768px) 100vw, 25vw"
                      />
                    ) : (
                      <div className={styles.imagePlaceholder}>Image managed from admin</div>
                    )}
                  </div>
                  {rp.modelNo && <span className={styles.relatedModel}>{rp.modelNo}</span>}
                  <h3>{rp.title}</h3>
                  <p>{rp.shortDesc}</p>
                  <span className={styles.relatedLink}>View Details <ArrowRight size={14} /></span>
                </Link>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
