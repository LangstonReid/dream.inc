import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import './guide-pointer.css';
import { computeLayout, curvePoint, easeOut, inView, readViewport, rectOf, type Layout, type Point, type Rect } from './guide-pointer-geometry';

export type GuidePointerStep = { id: string; target: string; title: string; body: string; click?: boolean };

export type GuidePointerProps = {
  step: GuidePointerStep;
  stepIndex: number;
  stepCount: number;
  onBack?: () => void;
  onNext: () => void;
  onClose: () => void;
};

type Phase = 'seeking' | 'travelling' | 'settled' | 'missing';

let lastArrowPos: Point | null = null;

function reducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function GuidePointer({ step, stepIndex, stepCount, onBack, onNext, onClose }: GuidePointerProps) {
  const [phase, setPhase] = useState<Phase>('seeking');
  const [target, setTarget] = useState<Rect | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [ripple, setRipple] = useState<Point | null>(null);
  const [busy, setBusy] = useState(false);

  const elRef = useRef<HTMLElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLParagraphElement>(null);
  const alive = useRef(true);
  const timers = useRef<number[]>([]);
  const rafs = useRef<number[]>([]);
  const phaseRef = useRef<Phase>('seeking');
  const programmatic = useRef(false);
  const advanced = useRef(false);
  const cb = useRef({ onNext, onClose, onBack });
  cb.current = { onNext, onClose, onBack };
  phaseRef.current = phase;

  const later = (fn: () => void, ms: number) => { const id = window.setTimeout(() => { if (alive.current) fn(); }, ms); timers.current.push(id); };
  const frame = (fn: (t: number) => void) => { const id = requestAnimationFrame((t) => { if (alive.current) fn(t); }); rafs.current.push(id); };
  const clearAll = () => { timers.current.forEach(clearTimeout); rafs.current.forEach(cancelAnimationFrame); timers.current = []; rafs.current = []; };

  const placeArrow = (p: Point) => { if (arrowRef.current) arrowRef.current.style.transform = `translate(${p.x}px, ${p.y}px)`; };

  const measure = useCallback(() => {
    const el = elRef.current;
    if (!el?.isConnected || !el.getClientRects().length) return null;
    const r = rectOf(el);
    const b = bubbleRef.current;
    const l = computeLayout(r, b?.offsetWidth ?? 272, b?.offsetHeight ?? 130, readViewport());
    setTarget(r); setLayout(l);
    return l;
  }, []);

  // Bind the FIRST matching target for the life of this step id, then scroll, then travel.
  useEffect(() => {
    alive.current = true; advanced.current = false; programmatic.current = false;
    setPhase('seeking'); setTarget(null); setLayout(null); setRipple(null); setBusy(false);
    elRef.current = null;
    const reduce = reducedMotion();
    let tries = 0;

    const travel = () => {
      const l = measure();
      if (!l) return;
      const to = l.arrow;
      const origin = document.querySelector<HTMLElement>('[data-tour="guide-origin"]');
      const originRect = origin ? rectOf(origin) : rectOf(elRef.current!);
      const from = lastArrowPos ?? { x: originRect.left, y: originRect.top };
      if (reduce || Math.hypot(to.x - from.x, to.y - from.y) < 2) {
        placeArrow(to); lastArrowPos = to; setPhase('settled'); return;
      }
      setPhase('travelling');
      placeArrow(from);
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / 600);
        const cur = elRef.current && measure();
        const dest = cur ? cur.arrow : to;
        const distance = Math.max(1, Math.hypot(dest.x - from.x, dest.y - from.y));
        const progress = t < 0.85 ? easeOut(t / 0.85) : 1 + (2 / distance) * Math.sin(((t - 0.85) / 0.15) * Math.PI);
        const p = curvePoint(from, dest, progress);
        placeArrow(p);
        if (t < 1) frame(tick); else { placeArrow(dest); lastArrowPos = dest; setPhase('settled'); }
      };
      frame(tick);
    };

    const look = () => {
      let el: HTMLElement | null = null;
      if (step.target.includes('data-tour')) {
        try { el = Array.from(document.querySelectorAll<HTMLElement>(step.target)).find((n) => n.getClientRects().length) ?? null; } catch { el = null; }
      }
      if (!el) { if (++tries < 25) later(look, 120); else setPhase('missing'); return; }
      elRef.current = el;
      const vp = readViewport();
      if (!inView(rectOf(el), vp)) {
        el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
        let previous = rectOf(el), stable = 0;
        const started = performance.now();
        const afterScroll = () => {
          const current = rectOf(el);
          stable = Math.abs(current.top - previous.top) + Math.abs(current.left - previous.left) < 0.5 ? stable + 1 : 0;
          previous = current;
          if (inView(current, readViewport()) && (reduce || stable >= 3)) travel();
          else if (performance.now() - started < 1800) frame(afterScroll);
          else setPhase('missing');
        };
        frame(afterScroll);
      } else travel();
    };
    look();

    const onMove = () => { frame(() => { if (phaseRef.current === 'settled') { const l = measure(); if (l) { placeArrow(l.arrow); lastArrowPos = l.arrow; } else if (!elRef.current?.isConnected) setPhase('missing'); } }); };
    const onResize = () => frame(() => {
      const el = elRef.current;
      // Reflow can put the button behind the fixed role bar. Reveal it before re-anchoring.
      if (el?.isConnected && !inView(rectOf(el), readViewport())) el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
      onMove();
    });
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onResize);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', onResize); vv?.addEventListener('scroll', onMove);

    return () => {
      alive.current = false; clearAll();
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onResize);
      vv?.removeEventListener('resize', onResize); vv?.removeEventListener('scroll', onMove);
      elRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.id]);

  // Remeasure once the bubble has real size.
  useLayoutEffect(() => { if (phase === 'settled') { const l = measure(); if (l) placeArrow(l.arrow); } }, [phase, measure]);
  useEffect(() => { if (phase === 'settled') titleRef.current?.focus({ preventScroll: true }); }, [phase, step.id]);

  // Manual click on the bound target: let it run natively, then advance once.
  useEffect(() => {
    if (!step.click) return;
    const el = elRef.current;
    if (!el) return;
    const onClick = () => {
      if (programmatic.current || advanced.current || !alive.current) return;
      advanced.current = true; clearAll(); setBusy(true);
      const r = rectOf(el);
      setRipple({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
      later(() => cb.current.onNext(), reducedMotion() ? 0 : 320);
    };
    el.addEventListener('click', onClick);
    return () => el.removeEventListener('click', onClick);
  }, [step.click, step.id, phase]);

  const next = () => {
    if (advanced.current || busy) return;
    const el = elRef.current;
    if (!step.click) { advanced.current = true; cb.current.onNext(); return; }
    if (!el?.isConnected || el.matches(':disabled,[aria-disabled="true"]')) return;
    setBusy(true);
    const r = rectOf(el);
    setRipple({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    later(() => {
      if (advanced.current || !elRef.current?.isConnected || elRef.current.matches(':disabled,[aria-disabled="true"]')) { setBusy(false); return; }
      advanced.current = true;
      programmatic.current = true;
      try { elRef.current.click(); } finally { programmatic.current = false; }
      if (alive.current) cb.current.onNext();
    }, reducedMotion() ? 0 : 320);
  };

  const close = () => { advanced.current = true; clearAll(); cb.current.onClose(); };
  const onKey = (e: React.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && alive.current && !document.querySelector('[role="dialog"][aria-modal="true"]')) close(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.id]);

  if (typeof document === 'undefined') return null;
  const words = step.body.split(/\s+/).filter(Boolean);
  const per = words.length > 1 ? 280 / (words.length - 1) : 0;
  const settled = phase === 'settled';
  const pad = 5;
  const bob = layout ? ({ right: ['-3px', '0px'], left: ['3px', '0px'], bottom: ['0px', '-3px'], top: ['0px', '3px'] } as const)[layout.placement] : ['0px', '0px'];

  return createPortal(
    <div className="gp-layer" data-testid="guide-pointer-layer" data-phase={phase} data-step-id={step.id} onKeyDown={onKey}>
      {phase === 'missing' ? (
        <div className="gp-status" role="status" aria-live="polite" data-testid="guide-pointer-missing">
          <p>This part of the page is not showing right now.</p>
          <button type="button" className="gp-close" onClick={close} aria-label="Close guide" data-testid="guide-pointer-close"><X size={15} aria-hidden /></button>
        </div>
      ) : (
        <>
          {target && settled && (
            <div className="gp-ring" data-on="true" data-testid="guide-pointer-ring" aria-hidden
              style={{ left: target.left - pad, top: target.top - pad, width: target.width + pad * 2, height: target.height + pad * 2 }} />
          )}
          {ripple && <div className="gp-ripple" data-testid="guide-pointer-ripple" aria-hidden style={{ left: ripple.x, top: ripple.y }} />}
          <div ref={arrowRef} className="gp-arrow" data-testid="guide-pointer-arrow" aria-hidden style={{ visibility: layout ? 'visible' : 'hidden' }}>
            <div className="gp-bob" style={{ ['--gp-bx' as string]: bob[0], ['--gp-by' as string]: bob[1] }}>
              <svg className="gp-arrow-inner" viewBox="0 0 18 18" style={{ transform: `rotate(${layout?.arrowAngle ?? 0}deg)` }}>
                <path d="M2 9 L16 2.5 L12.5 9 L16 15.5 Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
              </svg>
            </div>
          </div>
          <div ref={bubbleRef} className="gp-bubble" role="dialog" aria-modal="false" aria-labelledby={`gp-title-${step.id}`} aria-describedby={`gp-body-${step.id}`}
            data-testid="guide-pointer-bubble" data-placement={layout?.placement ?? 'bottom'} data-ready={settled && layout ? 'true' : 'false'}
            style={{ transform: layout ? `translate(${layout.bubble.x}px, ${layout.bubble.y}px)` : 'translate(-9999px, 0)' }}>
            <span className="gp-tail" aria-hidden style={layout && (layout.placement === 'left' || layout.placement === 'right') ? { top: layout.tail } : { left: layout?.tail ?? 20 }} />
            <div className="gp-head">
              <p id={`gp-title-${step.id}`} ref={titleRef} tabIndex={-1} className="gp-title" data-testid="guide-pointer-title">{step.title}</p>
              <button type="button" className="gp-close" onClick={close} aria-label="Close guide" data-testid="guide-pointer-close"><X size={15} aria-hidden /></button>
            </div>
            <p id={`gp-body-${step.id}`} className="gp-body" data-testid="guide-pointer-body">
              <span className="sr-only">{step.body}</span>
              {settled && words.map((w, i) => (
                <span key={`${step.id}-${i}`} aria-hidden className="gp-word" style={{ animationDelay: `${Math.round(i * per)}ms` }}>{w}{i < words.length - 1 ? ' ' : ''}</span>
              ))}
            </p>
            <div className="gp-foot">
              <span className="gp-count" data-testid="guide-pointer-count">{stepIndex + 1} of {stepCount}</span>
              <div className="gp-btns">
                <button type="button" className="gp-btn" onClick={() => cb.current.onBack?.()} disabled={!onBack} data-testid="guide-pointer-back">Back</button>
                <button type="button" className="gp-btn gp-btn-next" onClick={next} disabled={!settled || busy} data-testid="guide-pointer-next">Next</button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}

export default GuidePointer;
