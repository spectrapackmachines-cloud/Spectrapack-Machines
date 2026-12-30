'use client';

import { useRef, useState } from 'react';
import { Maximize2, Minus, Plus, X } from 'lucide-react';
import type { HeroCarouselSlide } from '@/lib/home-hero';
import { machineWorkflow, referenceImageViewBox } from '@/lib/machine-experience';
import styles from './MachineExplorer.module.css';

type Props = { slide: HeroCarouselSlide; onOpenChange: (open: boolean) => void };
const stages = ['Loading', 'Process', 'Result'] as const;

export default function MachineExplorer({ slide, onOpenChange }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const imageViewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; startX: number; startY: number }>();
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [stage, setStage] = useState(0);
  const workflow = machineWorkflow(slide.machineSlug);
  const image = slide.referenceImage || slide.image;
  const reset = () => { setZoom(1); setOffset({ x: 0, y: 0 }); drag.current = undefined; };
  const close = () => dialog.current?.close();

  return <>
    <button className={styles.openButton} type="button" aria-haspopup="dialog" onClick={() => {
      reset(); setStage(0); dialog.current?.showModal(); onOpenChange(true);
    }}><Maximize2 size={15} aria-hidden="true" /> Explore machine</button>
    <dialog ref={dialog} className={styles.dialog} aria-label={`Explore ${slide.title}`} onClose={() => onOpenChange(false)} onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className={styles.content}>
        <header className={styles.header}>
          <div><p>{slide.modelNo || slide.categoryName}</p><h2>{slide.title}</h2></div>
          <button className={styles.iconButton} type="button" aria-label="Close machine explorer" onClick={close}><X aria-hidden="true" size={22} /></button>
        </header>
        <div className={styles.columns}>
          <div>
            <div ref={imageViewport} className={styles.imageViewport} style={{ touchAction: zoom > 1 ? 'none' : 'auto' }} onPointerDown={event => {
              if (zoom === 1) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { x: event.clientX, y: event.clientY, startX: offset.x, startY: offset.y };
            }} onPointerMove={event => {
              if (!drag.current) return;
              const limitX = event.currentTarget.clientWidth * (zoom - 1) / 2;
              const limitY = event.currentTarget.clientHeight * (zoom - 1) / 2;
              setOffset({ x: Math.max(-limitX, Math.min(limitX, drag.current.startX + event.clientX - drag.current.x)), y: Math.max(-limitY, Math.min(limitY, drag.current.startY + event.clientY - drag.current.y)) });
            }} onPointerUp={() => { drag.current = undefined; }} onPointerCancel={() => { drag.current = undefined; }}>
              {/* The original view stays intact; zoom/pan never synthesizes a rear view. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {image ? <img src={image} alt={slide.imageAlt || slide.title} draggable={false} style={{ objectViewBox: referenceImageViewBox(image), transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }} /> : <p>Request a model-specific reference photograph.</p>}
            </div>
            <div className={styles.zoomControls} aria-label="Reference image magnification">
              <button className={styles.iconButton} type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => { setZoom(value => Math.max(1, value - 0.5)); setOffset({ x: 0, y: 0 }); }}><Minus aria-hidden="true" size={18} /></button>
              <output aria-live="polite">{Math.round(zoom * 100)}%</output>
              <button className={styles.iconButton} type="button" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom(value => Math.min(3, value + 0.5))}><Plus aria-hidden="true" size={18} /></button>
              <button className={styles.resetButton} type="button" onClick={() => { reset(); imageViewport.current?.scrollIntoView({ block: 'nearest' }); }}>Full view</button>
            </div>
            <p className={styles.note}>Single viewpoint; a verified 360° model is not available. Confirm the supplied configuration.</p>
          </div>
          <div className={styles.guide}>
            <h3>How the machine is used</h3>
            <p className={styles.note}>Workflow guide. The photograph does not animate these steps.</p>
            <div className={styles.stages} role="group" aria-label="Workflow stage">{stages.map((name, index) => <button key={name} type="button" aria-pressed={stage === index} onClick={() => setStage(index)}>{index + 1}. {name}</button>)}</div>
            <p className={styles.stageText} aria-live="polite">{workflow?.[stage] || 'Confirm the exact model, product sample and loading arrangement with our team before selecting an operating demonstration.'}</p>
            <dl className={styles.specification}><dt>Production rate</dt><dd>{slide.productionSpec || 'Request a capacity for your product and pack format.'}</dd></dl>
            <p className={styles.note}>Catalogue capacities depend on the configuration, product, film and handling. Measure accepted output in a sample trial; video duration is not a production-speed measurement.</p>
            {slide.machineSlug === 'semi-automatic-web-sealer-with-shrink-tunnel' && <p className={styles.note}>This catalogue shows SPSAWST-204 with a tunnel. The website also pictures a different standalone configuration; confirm the complete supplied assembly in the quotation.</p>}
            {slide.machineSlug === 'automatic-web-sealer-with-shrink-tunnel-box' && <p className={styles.note}>The tan SPAWST-202 catalogue configuration differs visually from the white/green product-reference photo. Their assembly equivalence has not been verified; confirm the exact supplied configuration.</p>}
            <a className={styles.enquire} href={slide.quoteHref}>Discuss this configuration</a>
          </div>
        </div>
        <section className={styles.description} aria-label="Complete machine description">
          <h3>Machine description</h3>
          <p>{slide.description || slide.subtitle}</p>
        </section>
      </div>
    </dialog>
  </>;
}
