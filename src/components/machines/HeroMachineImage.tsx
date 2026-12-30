'use client';

import Image from 'next/image';
import { useState } from 'react';
import { shouldBypassNextImageOptimization } from '@/lib/image-utils';
import { referenceImageViewBox } from '@/lib/machine-experience';

type Props = { src: string; alt: string; sizes: string; className: string };

// Mounted with an asset key: a title change must never retain the old machine
// while the next image downloads/decodes, including on slow connections.
export default function HeroMachineImage({ src, alt, sizes, className }: Props) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  return <>
    {state !== 'ready' && <span role="status" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'var(--on-brand-muted)', fontSize: '.8125rem' }}>{state === 'loading' ? 'Loading machine image…' : 'Machine image unavailable'}</span>}
    <Image src={src} alt={alt} fill quality={86} priority sizes={sizes} draggable={false} unoptimized={shouldBypassNextImageOptimization(src)} className={className} style={{ opacity: state === 'ready' ? 1 : 0, objectViewBox: referenceImageViewBox(src) }} onLoad={() => setState('ready')} onError={() => setState('error')} />
  </>;
}
