'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import type { DisplayVideo } from '@/lib/machine-videos';
import { shouldBypassNextImageOptimization } from '@/lib/image-utils';
import { referenceImageViewBox } from '@/lib/machine-experience';
import styles from './MachineMedia.module.css';

type Props = {
  title: string;
  image: string;
  imageAlt?: string;
  video?: DisplayVideo;
  priority?: boolean;
  paused?: boolean;
  autoPlay?: boolean;
  compact?: boolean;
};

const videoSources: Record<DisplayVideo['source'], string> = {
  higgsfield: 'higgsfield-video',
  gemini: 'gemini-video',
  supplied: 'supplied-video',
};

// Two machine cards may enter the viewport together.
let audiblePlayer: HTMLVideoElement | null = null;

function claimAudio(element: HTMLVideoElement) {
  if (element.paused || element.muted || element.volume === 0) return;
  if (audiblePlayer && audiblePlayer !== element && !audiblePlayer.paused) {
    audiblePlayer.muted = true;
  }
  audiblePlayer = element;
}

export default function MachineMedia({ title, image, imageAlt, video, priority = false, paused = false, autoPlay = false, compact = false }: Props) {
  const player = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(false);
  const [failed, setFailed] = useState(false);
  const availableVideo = video && !failed ? video : undefined;
  const videoSource = availableVideo && Object.hasOwn(videoSources, availableVideo.source) ? videoSources[availableVideo.source] : undefined;
  const playbackIntent = useRef<'auto' | 'play' | 'pause'>('auto');
  const globallyPaused = useRef(paused);
  const synchronize = useRef<() => void>(() => undefined);
  // Native media events are queued, including events caused by our own calls.
  const pendingEvents = useRef({ element: null as HTMLVideoElement | null, play: new Set<symbol>(), pause: 0 });

  useEffect(() => {
    setFailed(false);
    setMuted(false);
    playbackIntent.current = 'auto';
  }, [video?.src]);

  useEffect(() => {
    globallyPaused.current = paused;
    synchronize.current();
  }, [paused]);

  useEffect(() => {
    const element = player.current;
    if (!element || !availableVideo) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection;
    if (pendingEvents.current.element !== element) pendingEvents.current = { element, play: new Set<symbol>(), pause: 0 };
    const expected = pendingEvents.current;
    let inView = false;
    let active = true;
    const pausePlayback = () => {
      if (element.paused) return;
      expected.pause += 1;
      element.pause();
    };
    const syncPlayback = () => {
      if (!active) return;
      const suspended = globallyPaused.current || document.hidden || !inView;
      // Preferences govern autoplay; an explicit Play remains the user's choice.
      const wantsPlayback = playbackIntent.current === 'play' || (
        playbackIntent.current === 'auto' && autoPlay && !reducedMotion.matches && !connection?.saveData
      );
      if (suspended || !wantsPlayback) pausePlayback();
      else if (element.paused) {
        const attempt = Symbol();
        expected.play.add(attempt);
        void element.play().catch(error => {
          expected.play.delete(attempt);
          if (active && error?.name === 'NotAllowedError' && availableVideo.illustration && !element.muted) {
            element.muted = true;
            setMuted(true);
            syncPlayback();
          }
        });
      }
    };
    const onPlay = () => {
      claimAudio(element);
      const attempt = expected.play.values().next().value;
      if (attempt) expected.play.delete(attempt);
      else playbackIntent.current = 'play';
      syncPlayback();
    };
    const onPause = () => {
      if (expected.pause) expected.pause -= 1;
      else playbackIntent.current = 'pause';
      syncPlayback();
    };
    synchronize.current = syncPlayback;
    element.addEventListener('play', onPlay);
    element.addEventListener('pause', onPause);
    const observer = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; syncPlayback(); }, { threshold: 0.35 });
    observer.observe(element);
    reducedMotion.addEventListener('change', syncPlayback);
    connection?.addEventListener?.('change', syncPlayback);
    document.addEventListener('visibilitychange', syncPlayback);
    syncPlayback();
    return () => {
      active = false;
      if (audiblePlayer === element) audiblePlayer = null;
      synchronize.current = () => undefined;
      pausePlayback();
      element.removeEventListener('play', onPlay);
      element.removeEventListener('pause', onPause);
      observer.disconnect();
      reducedMotion.removeEventListener('change', syncPlayback);
      connection?.removeEventListener?.('change', syncPlayback);
      document.removeEventListener('visibilitychange', syncPlayback);
    };
  }, [availableVideo, autoPlay]);

  return (
    <figure className={`${styles.figure} ${compact ? styles.compact : ''}`} data-machine-media={availableVideo ? videoSource || 'machine-video' : 'product-image'}>
      <div className={`${styles.screen} ${availableVideo ? styles.videoScreen : ''}`}>
        {availableVideo ? (
          <video
            ref={player}
            className={styles.video}
            src={availableVideo.src}
            poster={availableVideo.poster}
            preload="none"
            playsInline
            muted={!availableVideo.illustration || muted}
            onVolumeChange={event => {
              claimAudio(event.currentTarget);
              setMuted(event.currentTarget.muted || event.currentTarget.volume === 0);
            }}
            loop
            controls
            aria-label={availableVideo.title}
            onError={() => setFailed(true)}
          />
        ) : image ? (
          <Image
            src={image}
            alt={imageAlt || `${title} by Spectra Pack Machines`}
            fill
            sizes={compact ? '(max-width: 900px) 100vw, 60vw' : '(max-width: 900px) 100vw, 50vw'}
            priority={priority}
            unoptimized={shouldBypassNextImageOptimization(image)}
            className={styles.poster}
            style={{ objectViewBox: referenceImageViewBox(image) }}
          />
        ) : <p className={styles.empty}>Ask our team for model photographs and a sample trial.</p>}
        {availableVideo?.illustration && muted && (
          <button type="button" className={styles.soundButton} onClick={() => {
            const element = player.current;
            if (!element) return;
            if (element.volume === 0) element.volume = 1;
            element.muted = false;
            setMuted(false);
            if (element.paused && !globallyPaused.current) void element.play().catch(() => undefined);
          }}>Sound on</button>
        )}
        {!availableVideo && <span className={styles.label}>Machine overview</span>}
      </div>
      {!availableVideo && <figcaption className={styles.caption}>
        <span>Spectra Pack Machines · Product reference</span>
        {!compact && <span>See the operating sequence below and request a trial with your product.</span>}
        {failed && <span role="status">The video could not load. The product image is shown instead.</span>}
      </figcaption>}
    </figure>
  );
}
