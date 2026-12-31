'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { CategoryCardData } from '@/lib/home-hero';
import type { ProductData } from '@/lib/data';
import { augerFeeder, automaticLHref, automaticLSlug, categoryMachinePreview } from '@/lib/machine-videos';
import { machineHeroSummary, machineHeroTitle, referenceImageViewBox } from '@/lib/machine-experience';
import { shouldBypassNextImageOptimization } from '@/lib/image-utils';
import MachineYouTube, { demosFirst } from '@/components/machines/MachineYouTube';
import MachineMedia from '@/components/machines/MachineMedia';
import styles from './CategoryMachineCards.module.css';

export default function CategoryMachineCards({ categories, products }: { categories: CategoryCardData[]; products: ProductData[] }) {
  const grid = useRef<HTMLUListElement>(null);
  const signature = categories.map(category => `${category.slug}:${category.name}:${category.description}`).join('|');
  useEffect(() => {
    const element = grid.current;
    if (!element) return;
    let live = true;
    let frame = 0;
    let lastWidth = -1;
    const measure = () => {
      if (!live) return;
      for (const field of ['eyebrow', 'title', 'description']) {
        const nodes = Array.from(element.querySelectorAll<HTMLElement>(`[data-card-field="${field}"]`));
        nodes.forEach(node => { node.style.minHeight = '0px'; });
        const heights = nodes.map(node => node.getBoundingClientRect().height);
        nodes.forEach(node => { node.style.removeProperty('min-height'); });
        element.style.setProperty(`--card-${field}-height`, `${Math.ceil(Math.max(0, ...heights))}px`);
      }
    };
    const queue = () => { if (live) { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); } };
    const resize = () => { if (element.clientWidth !== lastWidth) { lastWidth = element.clientWidth; queue(); } };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : undefined;
    observer?.observe(element);
    window.addEventListener('resize', resize);
    void document.fonts?.ready.then(queue);
    resize();
    return () => { live = false; cancelAnimationFrame(frame); observer?.disconnect(); window.removeEventListener('resize', resize); };
  }, [signature]);

  const cards = categories.map(category => ({ category, media: categoryMachinePreview(category, products) }));
  const ordered = demosFirst(cards, card => card.media.machineSlug || card.category.slug);
  return <ul ref={grid} className={styles.grid} aria-label="Packaging machine categories">
    {ordered.map(({ category, media }) => <CategoryCard key={category.slug} category={category} media={media} />)}
  </ul>;
}

function CategoryCard({ category, media }: { category: CategoryCardData; media: ReturnType<typeof categoryMachinePreview> }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => { setImageFailed(false); }, [media.image]);
  const directLink = ['carton-stretch-wrapping-machine', augerFeeder?.slug, 'flexible-roller-conveyor', 'modular-belt-conveyor'].includes(category.slug);
  const title = machineHeroTitle(category.slug, category.name);
  return <li className={styles.item}>
    <article className={styles.card} data-category-card={category.slug} aria-labelledby={`category-title-${category.slug}`}
      onPointerEnter={event => { if (event.pointerType === 'mouse' || event.pointerType === 'pen') setHovered(true); }}
      onPointerLeave={() => setHovered(false)} onFocusCapture={() => setFocused(true)}
      onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false); }}>
      <div className={styles.visual} data-preview-machine={media.machineSlug}>
        {media.video ? <MachineMedia title={title} image={media.image} imageAlt={media.imageAlt} video={media.video} autoPlay={media.video.illustration || hovered || focused} compact />
          : media.image && !imageFailed ? <Image key={media.image} src={media.image} alt={media.imageAlt} fill sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw" className={styles.image} style={{ objectViewBox: referenceImageViewBox(media.image) }} unoptimized={shouldBypassNextImageOptimization(media.image)} onError={() => setImageFailed(true)} />
            : <p className={styles.unavailable}>A matching machine reference is not available.</p>}
      </div>
      <div className={styles.content}>
        <span className={styles.eyebrow} data-card-field="eyebrow">{category.accent}</span>
        <h3 id={`category-title-${category.slug}`} className={styles.title} data-card-field="title">{title}</h3>
        <p className={styles.description} data-card-field="description">{machineHeroSummary(media.machineSlug || category.slug, category.description)}</p>
        {!media.video?.illustration && (
          <p className={styles.previewStatus}>{media.video ? 'Reviewed 10-second operating preview' : 'Image reference · verified video unavailable'}</p>
        )}
        <div className={styles.cardMeta}>
          <span className={styles.count}>{category.machineCount} {category.machineCount === 1 ? 'machine' : 'machines'}</span>
          <MachineYouTube slug={media.machineSlug || category.slug} title={title} />
        </div>
        {media.machineSlug === automaticLSlug && <Link href={automaticLHref} className={styles.link}>View Automatic L Sealer <ArrowRight size={15} aria-hidden="true" /></Link>}
        {directLink ? (
          <Link href={`/products/${category.slug}`} className={styles.link}>View machine <ArrowRight size={15} aria-hidden="true" /></Link>
        ) : <Link href={`/products/category/${category.slug}`} className={styles.link} aria-label={`View ${category.name} category`}>View category <ArrowRight size={15} aria-hidden="true" /></Link>}
      </div>
    </article>
  </li>;
}
