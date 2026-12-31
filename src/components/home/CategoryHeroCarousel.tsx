'use client';

import MachineYouTube from '@/components/machines/MachineYouTube';
import MachineMedia from '@/components/machines/MachineMedia';
import HeroMachineImage from '@/components/machines/HeroMachineImage';
import type { HeroCarouselSlide } from '@/lib/home-hero';
import { shouldBypassNextImageOptimization } from '@/lib/image-utils';
import { heroMachineVideo } from '@/lib/machine-videos';
import { heroReferenceNotice } from '@/lib/machine-experience';
import {
  ArrowRight,
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import styles from './CategoryHeroCarousel.module.css';

interface CategoryHeroCarouselProps {
  slides: HeroCarouselSlide[];
}

const AUTO_SLIDE_DELAY_MS = 15000;

const isExternalHref = (href: string) =>
  href.startsWith('http://') || href.startsWith('https://');

const getPreferredInitialIndex = (slides: HeroCarouselSlide[]) => {
  const firstSlideWithImage = slides.findIndex((slide) => slide.image.trim());
  return firstSlideWithImage >= 0 ? firstSlideWithImage : 0;
};

const getResolvedSlideIndex = (
  currentIndex: number | null,
  slides: HeroCarouselSlide[],
) =>
  currentIndex !== null && currentIndex < slides.length
    ? currentIndex
    : getPreferredInitialIndex(slides);

const getTitleSizeClass = (title: string) => {
  const normalizedTitle = title.trim();

  if (normalizedTitle.length >= 84) {
    return styles.titleCompact;
  }

  if (normalizedTitle.length >= 54) {
    return styles.titleMedium;
  }

  return '';
};

const HERO_IMAGE_SIZES =
  '(max-width: 900px) 100vw, (max-width: 1280px) 64vw, 1080px';
const HERO_PRELOAD_WIDTHS = [640, 750, 828, 1080, 1200, 1920, 2048, 3840];

const getHeroPreloadSource = (source: string, width = 1080) => {
  const normalizedSource = source.trim();

  if (shouldBypassNextImageOptimization(normalizedSource)) {
    return normalizedSource;
  }

  if (
    !normalizedSource.startsWith('/') &&
    !normalizedSource.startsWith('https://')
  ) {
    return normalizedSource;
  }

  return `/_next/image?url=${encodeURIComponent(normalizedSource)}&w=${width}&q=86`;
};

export default function CategoryHeroCarousel({
  slides,
}: CategoryHeroCarouselProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [isInteractionPaused, setIsInteractionPaused] = useState(false);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const isAutoPaused = isInteractionPaused || isUserPaused;

  useEffect(() => {
    if (!slides.length) return undefined;

    setActiveIndex((current) =>
      current !== null && current < slides.length ? current : null,
    );
  }, [slides]);

  useEffect(() => {
    if (slides.length <= 1 || isAutoPaused) {
      return undefined;
    }

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    );
    let timerId: number | undefined;
    const schedule = () => {
      window.clearTimeout(timerId);
      if (prefersReducedMotion.matches || document.hidden) return;
      timerId = window.setTimeout(() => {
        setActiveIndex((current) => (getResolvedSlideIndex(current, slides) + 1) % slides.length);
      }, AUTO_SLIDE_DELAY_MS);
    };
    schedule();
    prefersReducedMotion.addEventListener('change', schedule);
    document.addEventListener('visibilitychange', schedule);
    return () => {
      window.clearTimeout(timerId);
      prefersReducedMotion.removeEventListener('change', schedule);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [activeIndex, isAutoPaused, slides]);

  useEffect(() => {
    if (slides.length <= 1) return;

    const currentIndex = getResolvedSlideIndex(activeIndex, slides);
    const nextSlide = slides[(currentIndex + 1) % slides.length];
    if (!nextSlide) return;

    const nextVideo = heroMachineVideo(nextSlide.id, nextSlide.detailHref);
    const imageSources = new Set(
      [nextVideo?.poster ?? nextSlide.referenceImage ?? nextSlide.image]
        .filter((source): source is string => Boolean(source?.trim()))
        .map((source) => source.trim()),
    );
    const preloadedImages: HTMLImageElement[] = [];

    const preloadTimer = window.setTimeout(() => {
      imageSources.forEach((source) => {
        const preloadedImage = new window.Image();
        preloadedImage.decoding = 'async';

        if (!shouldBypassNextImageOptimization(source)) {
          preloadedImage.sizes = HERO_IMAGE_SIZES;
          preloadedImage.srcset = HERO_PRELOAD_WIDTHS.map(
            (width) => `${getHeroPreloadSource(source, width)} ${width}w`,
          ).join(', ');
        }

        preloadedImage.src = getHeroPreloadSource(source);
        preloadedImages.push(preloadedImage);
      });
    }, 180);

    return () => {
      window.clearTimeout(preloadTimer);
      preloadedImages.length = 0;
    };
  }, [activeIndex, slides]);

  if (!slides.length) {
    return null;
  }

  const displayedIndex = getResolvedSlideIndex(activeIndex, slides);

  const goToPrev = () => {
    setActiveIndex(
      (current) =>
        (getResolvedSlideIndex(current, slides) - 1 + slides.length) %
        slides.length,
    );
  };

  const goToNext = () => {
    setActiveIndex(
      (current) => (getResolvedSlideIndex(current, slides) + 1) % slides.length,
    );
  };

  const renderActionLink = (
    href: string,
    className: string,
    children: ReactNode,
    isActive: boolean,
  ) => {
    if (isExternalHref(href)) {
      return (
        <a
          href={href}
          className={className}
          target="_blank"
          rel="noopener noreferrer"
          tabIndex={isActive ? undefined : -1}
        >
          {children}
        </a>
      );
    }

    return (
      <Link
        href={href}
        className={className}
        prefetch={isActive}
        tabIndex={isActive ? undefined : -1}
      >
        {children}
      </Link>
    );
  };

  return (
    <section
      className={styles.hero}
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured packaging machine lines"
      data-auto-paused={isAutoPaused ? 'true' : undefined}
      data-motion-paused={isUserPaused ? 'true' : undefined}
      onFocusCapture={(event) => {
        const target = event.target as HTMLElement;
        if (target.matches(':focus-visible') || target.tagName === 'VIDEO') setIsInteractionPaused(true);
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsInteractionPaused(false);
        }
      }}
    >
      <div className="container">
        <div className={styles.viewport}>
          {slides
            .filter((_, slideIndex) => slideIndex === displayedIndex)
            .map((slide, indexWithinActiveSlides) => {
              const index = displayedIndex + indexWithinActiveSlides;
              const isActive = index === displayedIndex;
              const HeadingTag = 'h2';
              const machineImageSrc = slide.referenceImage || slide.image;
              const video = heroMachineVideo(slide.id, slide.detailHref);
              const usesTransparentCutout = Boolean(slide.referenceImage);
              const machineImageClassName = `${styles.machineImage} ${
                usesTransparentCutout ? styles.machineImageCutout : ''
              }`;

              return (
                <article
                  key="active-machine"
                  className={`${styles.slide} ${isActive ? styles.slideActive : ''}`}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${slide.title}, ${index + 1} of ${slides.length}`}
                  aria-hidden={!isActive}
                  data-slide-id={slide.id}
                  data-machine-slug={slide.machineSlug}
                >
                  <div key={`copy-${slide.id}`} className={styles.copyColumn}>
                    <h1 className={styles.siteHeading}>Packaging machine manufacturer in India</h1>
                    <div className={styles.eyebrowRow}>
                      <span className={styles.eyebrow}>{slide.accent}</span>
                      <span className={styles.slideCount}>
                        {String(index + 1).padStart(2, '0')}
                        <span aria-hidden="true"> / </span>
                        {String(slides.length).padStart(2, '0')}
                      </span>
                    </div>

                    <p className={styles.categoryLabel}>{slide.categoryName}</p>
                    <HeadingTag
                      className={`${styles.title} ${getTitleSizeClass(slide.title)}`}
                    >
                      {slide.title}
                    </HeadingTag>
                    <p className={styles.subtitle}>{slide.subtitle}</p>


                    <div className={styles.actions}>
                      {renderActionLink(
                        slide.quoteHref,
                        styles.quoteButton,
                        'Get Quote',
                        isActive,
                      )}
                      {renderActionLink(
                        slide.detailHref,
                        styles.detailLink,
                        <>
                          {slide.detailLabel}
                          <ArrowRight aria-hidden="true" size={17} />
                        </>,
                        isActive,
                      )}
                      <MachineYouTube slug={slide.machineSlug} title={slide.title} active={isActive} />
                    </div>

                    <div className={styles.assuranceRow}>
                      <span>
                        <BadgeCheck aria-hidden="true" size={17} />
                        Made by Spectra Pack
                      </span>
                      <span>Configured for your production line</span>
                    </div>
                  </div>

                  <div key={`visual-${slide.id}`} className={styles.visualColumn}>
                    <div className={`${styles.machineStage} ${['pvc-belt-conveyor', 'automatic-carton-taping-with-box-strapping'].includes(slide.machineSlug || '') ? styles.machineStageProminent : ''} ${video ? styles.videoStage : ''}`}>
                      {isActive ? (
                        video ? (
                          <MachineMedia key={video.src} title={slide.title} image={machineImageSrc} imageAlt={slide.imageAlt} video={video} paused={isUserPaused} autoPlay compact priority />
                        ) : machineImageSrc ? (
                          <HeroMachineImage
                            key={machineImageSrc}
                            src={machineImageSrc}
                            alt={slide.imageAlt}
                            sizes={HERO_IMAGE_SIZES}
                            className={machineImageClassName}
                          />
                        ) : (
                          <div className={styles.machinePlaceholder}>
                            Image managed from admin
                          </div>
                        )
                      ) : null}
                    </div>
                    {!video?.illustration && (
                      <div className={styles.mediaTools}>
                        <p className={styles.mediaNotice}>{video ? 'Reviewed complete operation · drag-to-rotate 360 data unavailable.' : heroReferenceNotice(slide.id, slide.machineSlug)}</p>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
        </div>

        {slides.length > 1 ? (
          <div
            className={styles.pagination}
            aria-label="Featured machine line progress"
          >
            <span className={styles.paginationLabel}>Machine collection</span>
            <span
              className={styles.paginationTrack}
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={slides.length}
              aria-valuenow={displayedIndex + 1}
              aria-valuetext={`${slides[displayedIndex].title}, slide ${displayedIndex + 1} of ${slides.length}`}
            >
              <span
                className={styles.paginationFill}
                style={{
                  width: `${((displayedIndex + 1) / slides.length) * 100}%`,
                }}
              />
            </span>
            <span className={styles.paginationValue} aria-hidden="true">
              {String(displayedIndex + 1).padStart(2, '0')}
              <span> / {String(slides.length).padStart(2, '0')}</span>
            </span>
            <button
              type="button"
              className={styles.pauseButton}
              onClick={() => setIsUserPaused((current) => !current)}
              aria-label={
                isUserPaused
                  ? 'Resume featured machine carousel'
                  : 'Pause featured machine carousel'
              }
              aria-pressed={isUserPaused}
            >
              {isUserPaused ? (
                <Play aria-hidden="true" size={13} />
              ) : (
                <Pause aria-hidden="true" size={13} />
              )}
            </button>
          </div>
        ) : null}
      </div>
      {slides.length > 1 && <>
        <button className={`${styles.control} ${styles.controlPrev}`} onClick={goToPrev} type="button" aria-label="Show previous machine">
          <ChevronLeft aria-hidden="true" size={28} />
        </button>
        <button className={`${styles.control} ${styles.controlNext}`} onClick={goToNext} type="button" aria-label="Show next machine">
          <ChevronRight aria-hidden="true" size={28} />
        </button>
      </>}
    </section>
  );
}
