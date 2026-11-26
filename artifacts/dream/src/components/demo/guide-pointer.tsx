import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pause, Play, X } from 'lucide-react';
import './guide-pointer.css';
import {
  ARROW, anchorElement, collectOccupancy, computeLayout, curvePoint, easeIn, easeOut, edgePoint, inView, overlapArea, protectedRects, readViewport, rectOf,
  type Layout, type Occupancy, type Point, type Rect,
} from './guide-pointer-geometry';

export type GuidePointerAction = 'point' | 'click' | 'type';
export type GuidePointerStep = { id: string; target: string; title: string; body: string; click?: boolean; action?: GuidePointerAction; typeText?: string };
export type GuidePointerRelated = { id: string; label: string; onSelect: () => void };

export type GuidePointerProps = {
  step: GuidePointerStep;
  stepIndex: number;
  stepCount: number;
  onBack?: () => void;
  onNext: () => void;
  onClose: () => void;
  onTarget?: (el: HTMLElement) => void;
  onPlayToggle?: () => void;
  playing?: boolean;
  onHover?: (hovered: boolean) => void;
  autoDelay?: number;
  exiting?: boolean;
  related?: GuidePointerRelated[];
  nextLabel?: string;
};

type Phase = 'seeking' | 'travelling' | 'settled' | 'missing' | 'exiting';

/** Shared across mounts and route changes so the next step arrives from where the last one left. */
let lastArrowPos: Point | null = null;

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const isMobile = () => typeof window !== 'undefined' && window.innerWidth < 768;
const isTypingField = (n: Element | null) => !!n && (n instanceof HTMLInputElement || n instanceof HTMLTextAreaElement || n instanceof HTMLSelectElement || (n as HTMLElement).isContentEditable);

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, value); else el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

export function GuidePointer({
  step, stepIndex, stepCount, onBack, onNext, onClose, onTarget, onPlayToggle, playing = false, onHover, autoDelay = 4000, exiting = false, related, nextLabel = 'Next',
}: GuidePointerProps) {
  const [phase, setPhase] = useState<Phase>('seeking');
  const [target, setTarget] = useState<Rect | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [ripple, setRipple] = useState<Point | null>(null);
  const [busy, setBusy] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [mobile, setMobile] = useState(isMobile);
  const [sheetBottom, setSheetBottom] = useState(0);

  const elRef = useRef<HTMLElement | null>(null);
  const anchorRef = useRef<HTMLElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLParagraphElement>(null);
  const alive = useRef(true);
  const timers = useRef<number[]>([]);
  const rafs = useRef<number[]>([]);
  const phaseRef = useRef<Phase>('seeking');
  const advanced = useRef(false);
  const boundFor = useRef<HTMLElement | null>(null);
  const rebind = useRef<() => void>(() => {});
  const lift = useRef<() => void>(() => {});
  const forceSheet=useRef(false);
  const occRef = useRef<Occupancy | null>(null);
  const occStale = useRef(true);
  const pocketRef=useRef<{element:HTMLElement;margin:string}|null>(null);
  const cb = useRef({ onNext, onClose, onBack, onTarget, onPlayToggle, onHover });
  cb.current = { onNext, onClose, onBack, onTarget, onPlayToggle, onHover };
  phaseRef.current = phase;
  const action: GuidePointerAction = step.action ?? (step.click ? 'click' : 'point');

  const later = (fn: () => void, ms: number) => { const id = window.setTimeout(() => { if (alive.current) fn(); }, ms); timers.current.push(id); return id; };
  const frame = (fn: (t: number) => void) => { const id = requestAnimationFrame((t) => { if (alive.current) fn(t); }); rafs.current.push(id); };
  const clearAll = () => { timers.current.forEach(clearTimeout); rafs.current.forEach(cancelAnimationFrame); timers.current = []; rafs.current = []; };
  const placeArrow = (p: Point) => { if (arrowRef.current) arrowRef.current.style.transform = `translate(${p.x}px, ${p.y}px)`; };

  const measure = useCallback(() => {
    const el = elRef.current;
    if (!el?.isConnected || !el.getClientRects().length) return null;
    const vp = readViewport();
    const a = anchorElement(el, vp);
    anchorRef.current = a;
    const raw = rectOf(a);
    const r = a === el ? raw : raw;
    const m = window.innerWidth < 768||forceSheet.current;
    setMobile(m); setSheetBottom(vp.bottomInset);
    setTarget(r);
    if (m) { setLayout(null); return { arrow: { x: 0, y: 0 } } as Layout; }
    const b = bubbleRef.current;
    // Occupancy is a DOM walk: refresh only when marked stale (settle, scroll, resize), reuse during flight.
    if (!occRef.current || (occStale.current && phaseRef.current !== 'travelling')) { occRef.current = collectOccupancy(el, vp); occStale.current = false; }
    const bw=b?.offsetWidth??296,bh=b?.offsetHeight??150;
    let l = computeLayout(r,bw,bh,vp,protectedRects(el),occRef.current);
    const bubbleRect={left:l.bubble.x,top:l.bubble.y,width:bw,height:bh};
    // Dense explanation cards can opt into temporary blank space rather than obscure quotes or stretch a connector.
    if(!pocketRef.current&&el.hasAttribute('data-guide-space-after')&&
      (Math.hypot(l.bubble.x-l.arrow.x,l.bubble.y-l.arrow.y)>220||occRef.current.text.some(t=>overlapArea(bubbleRect,t)>0))){
      pocketRef.current={element:el,margin:el.style.marginBottom};
      el.style.marginBottom=`${bh+56}px`;
      occRef.current=collectOccupancy(el,vp);
      l=computeLayout(rectOf(a),bw,bh,vp,protectedRects(el),occRef.current);
    }
    if(!l.clean){forceSheet.current=true;setMobile(true);setLayout(null);return {arrow:{x:0,y:0}} as Layout;}
    setLayout(l);
    return l;
  }, []);

  // Bind the first visible data-tour match for this step id, reveal it, then travel.
  useEffect(() => {
    alive.current = true; advanced.current = false; boundFor.current = null;forceSheet.current=false; occRef.current = null; occStale.current = true;
    setPhase('seeking'); setTarget(null); setLayout(null); setRipple(null); setBusy(false);
    elRef.current = null;
    const reduce = reducedMotion();
    let tries = 0;
    let padded:HTMLElement|null=null,oldPadding='';
    const reserveSpace=()=>{
      if(window.innerWidth>=768&&!forceSheet.current)return;
      if(padded)return;
      let node=elRef.current?.parentElement;
      while(node&&node!==document.body){
        if(/auto|scroll/.test(getComputedStyle(node).overflowY)&&node.scrollHeight>node.clientHeight)break;
        node=node.parentElement;
      }
      padded=node??document.body;oldPadding=padded.style.paddingBottom;
      padded.style.paddingBottom=`${parseFloat(getComputedStyle(padded).paddingBottom)+(bubbleRef.current?.offsetHeight??180)+32}px`;
    };

    const settle = (to: Point | null) => { occStale.current = true; if (to) { placeArrow(to); lastArrowPos = to; } setPhase('settled'); };

    const travel = () => {
      const l = measure();
      if (!l) return;
      if (window.innerWidth < 768||forceSheet.current) { settle(null); return; }
      const to = l.arrow;
      const origin = document.querySelector<HTMLElement>('[data-tour="guide-origin"]');
      const o = origin ? rectOf(origin) : null;
      const from = lastArrowPos ?? (o ? { x: o.left, y: o.top } : edgePoint(to, readViewport()));
      if (reduce || Math.hypot(to.x - from.x, to.y - from.y) < 2) { settle(to); return; }
      setPhase('travelling');
      placeArrow(from);
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / 600);
        const cur = measure();
        const dest = cur ? cur.arrow : to;
        const distance = Math.max(1, Math.hypot(dest.x - from.x, dest.y - from.y));
        const progress = t < 0.85 ? easeOut(t / 0.85) : 1 + (2 / distance) * Math.sin(((t - 0.85) / 0.15) * Math.PI);
        placeArrow(curvePoint(from, dest, progress));
        if (t < 1) frame(tick); else settle(dest);
      };
      frame(tick);
    };

    // On phones, keep the real target above the bottom sheet.
    const liftAboveSheet = () => {
      if (window.innerWidth >= 768&&!forceSheet.current) return;
      reserveSpace();
      const a = anchorRef.current ?? elRef.current;
      const sheet = bubbleRef.current;
      if (!a || !sheet) return;
      const vp = readViewport();
      const r = rectOf(a);
      const sheetTop = sheet.getBoundingClientRect().top - 12;
      const room = sheetTop - vp.topInset - 16;
      const want = Math.min(r.height, room);
      let distance=r.top+want>sheetTop?r.top+want-sheetTop:r.top<vp.topInset+8?r.top-vp.topInset-8:0;
      let node=a.parentElement;
      while(node&&node!==document.body&&Math.abs(distance)>0.5){
        if(/auto|scroll/.test(getComputedStyle(node).overflowY)&&node.scrollHeight>node.clientHeight){
          const before=node.scrollTop;node.scrollTop+=distance;distance-=node.scrollTop-before;
        }
        node=node.parentElement;
      }
      if(Math.abs(distance)>0.5)window.scrollBy({top:distance,behavior:'auto'});
    };
    lift.current=liftAboveSheet;

    const look = () => {
      let el: HTMLElement | null = null;
      if (step.target.includes('data-tour')) {
        try { el = Array.from(document.querySelectorAll<HTMLElement>(step.target)).find((n) => n.getClientRects().length) ?? null; } catch { el = null; }
      }
      if (!el) { if (++tries < 25) later(look, 120); else setPhase('missing'); return; }
      elRef.current = el;
      if (boundFor.current !== el) { boundFor.current = el; cb.current.onTarget?.(el); }
      const vp = readViewport();
      const a = anchorElement(el, vp);
      anchorRef.current = a;
      reserveSpace();
      if (!inView(rectOf(a), vp)) {
        a.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
        let previous = rectOf(a), stable = 0;
        const started = performance.now();
        const afterScroll = () => {
          const current = rectOf(a);
          stable = Math.abs(current.top - previous.top) + Math.abs(current.left - previous.left) < 0.5 ? stable + 1 : 0;
          previous = current;
          if (reduce || stable >= 3) { liftAboveSheet(); travel(); }
          else if (performance.now() - started < 1800) frame(afterScroll);
          else { liftAboveSheet(); travel(); }
        };
        frame(afterScroll);
      } else { frame(() => { liftAboveSheet(); travel(); }); }
    };
    rebind.current = () => { tries = 0; look(); };
    look();

    const onMove = () => { occStale.current = true; frame(() => {
      const p = phaseRef.current;
      if (p !== 'settled') return;
      if (!elRef.current?.isConnected) { setPhase('seeking'); rebind.current(); return; }
      const l = measure();
      if (l && window.innerWidth >= 768) { placeArrow(l.arrow); lastArrowPos = l.arrow; }
    }); };
    const onResize = () => { occStale.current = true; frame(() => {
      const el = elRef.current;
      const vp = readViewport();
      const a = el ? anchorElement(el, vp) : null;
      if (a?.isConnected && !inView(rectOf(a), vp) && !isTypingField(document.activeElement)) a.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
      onMove();
    }); };
    // Same-route rerenders can swap the bound node; rebind by selector, never by coordinates.
    const mo = new MutationObserver(() => { if (elRef.current && !elRef.current.isConnected && phaseRef.current === 'settled') onMove(); });
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onResize);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', onResize); vv?.addEventListener('scroll', onMove);

    return () => {
      alive.current = false; clearAll(); mo.disconnect();
      if(padded)padded.style.paddingBottom=oldPadding;
      if(pocketRef.current){pocketRef.current.element.style.marginBottom=pocketRef.current.margin;pocketRef.current=null;}
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onResize);
      vv?.removeEventListener('resize', onResize); vv?.removeEventListener('scroll', onMove);
      elRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.id]);

  // Remeasure once the bubble has real size.
  useLayoutEffect(() => { if (phase === 'settled') { occStale.current = true; if(isMobile()||forceSheet.current)lift.current();const l = measure(); if (l && !isMobile()&&!forceSheet.current) { placeArrow(l.arrow); lastArrowPos = l.arrow; } } }, [phase, measure]);
  useEffect(() => {
    if (phase === 'settled' && !isTypingField(document.activeElement)) titleRef.current?.focus({ preventScroll: true });
  }, [phase, step.id]);

  // Exit: arrow leaves to the nearest edge and that edge becomes the next origin.
  useEffect(() => {
    if (!exiting) return;
    clearAll();
    setPhase('exiting');
    const vp = readViewport();
    const from = lastArrowPos ?? { x: vp.width / 2, y: vp.height / 2 };
    const to = edgePoint(from, vp);
    lastArrowPos = to;
    if (reducedMotion() || isMobile()) return;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 240);
      placeArrow(curvePoint(from, to, easeIn(t)));
      if (t < 1) frame(tick);
    };
    frame(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exiting]);

  const next = () => {
    if (advanced.current || busy || exiting) return;
    if (action === 'point') { advanced.current = true; cb.current.onNext(); return; }
    const el = elRef.current;
    if (!el?.isConnected || el.matches(':disabled,[aria-disabled="true"]')) return;
    setBusy(true);
    const reduce = reducedMotion();
    const r = rectOf(anchorRef.current ?? el);
    if (action === 'click') {
      setRipple({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
      later(() => {
        const cur = elRef.current;
        if (advanced.current || !cur?.isConnected || cur.matches(':disabled,[aria-disabled="true"]')) { setBusy(false); return; }
        advanced.current = true;
        cur.click();
        if (alive.current) cb.current.onNext();
      }, reduce ? 0 : 320);
      return;
    }
    // type
    const field = (el.matches('input, textarea') ? el : el.querySelector('input, textarea')) as HTMLInputElement | HTMLTextAreaElement | null;
    const text = step.typeText ?? '';
    if (!field) { advanced.current = true; cb.current.onNext(); return; }
    advanced.current = true;
    if (reduce || !text) { setNativeValue(field, text); cb.current.onNext(); return; }
    let i = 0;
    const typeOne = () => {
      i += 1;
      setNativeValue(field, text.slice(0, i));
      if (i < text.length) later(typeOne, 14); else later(() => cb.current.onNext(), 260);
    };
    setNativeValue(field, '');
    later(typeOne, 60);
  };
  const nextRef = useRef(next);
  nextRef.current = next;

  // Autoplay: advance after autoDelay while settled, paused by hover.
  useEffect(() => {
    if (!playing || phase !== 'settled' || hovered || busy || exiting) return;
    const id = window.setTimeout(() => { if (alive.current) nextRef.current(); }, autoDelay);
    return () => clearTimeout(id);
  }, [playing, phase, hovered, busy, exiting, autoDelay, step.id]);

  // All keyboard handling (pause on any key, arrows, Escape) belongs to the controller.

  const hover = (v: boolean) => { setHovered(v); cb.current.onHover?.(v); };
  const close = () => { advanced.current = true; clearAll(); cb.current.onClose(); };

  if (typeof document === 'undefined') return null;
  const words = step.body.split(/\s+/).filter(Boolean);
  const per = words.length > 1 ? 280 / (words.length - 1) : 0;
  const settled = phase === 'settled';
  const pad = 5;
  const bob = layout ? ({ right: ['-3px', '0px'], left: ['3px', '0px'], bottom: ['0px', '-3px'], top: ['0px', '3px'] } as const)[layout.placement] : ['0px', '0px'];
  const ready = settled && (mobile || !!layout);

  return createPortal(
    <div className="gp-layer" data-guide-ui="" data-testid="guide-pointer-layer" data-phase={phase} data-mobile={mobile ? 'true' : 'false'} data-step-id={step.id} data-action={action}>
      {phase === 'missing' ? (
        <div className="gp-status" role="status" aria-live="polite" data-testid="guide-pointer-missing" style={{ bottom: sheetBottom + 16 }}>
          <p>This part of the page is not showing right now.</p>
          <button type="button" className="gp-close" onClick={close} aria-label="Close guide" data-testid="guide-pointer-close"><X size={15} aria-hidden /></button>
        </div>
      ) : (
        <>
          {target && (settled || phase === 'exiting') && (
            <div className="gp-ring" data-on="true" data-persist={mobile ? 'true' : 'false'} data-testid="guide-pointer-ring" aria-hidden
              style={{ left: target.left - pad, top: target.top - pad, width: target.width + pad * 2, height: target.height + pad * 2 }} />
          )}
          {ripple && <div className="gp-ripple" data-testid="guide-pointer-ripple" aria-hidden style={{ left: ripple.x, top: ripple.y }} />}
          {!mobile && (
            <div ref={arrowRef} className="gp-arrow" data-testid="guide-pointer-arrow" aria-hidden style={{ visibility: layout || phase === 'exiting' ? 'visible' : 'hidden', width: ARROW, height: ARROW }}>
              <div className="gp-bob" style={{ ['--gp-bx' as string]: bob[0], ['--gp-by' as string]: bob[1] }}>
                <svg className="gp-arrow-inner" viewBox="0 0 18 18" style={{ transform: `rotate(${layout?.arrowAngle ?? 0}deg)` }}>
                  <path d="M2 9 L16 2.5 L12.5 9 L16 15.5 Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
                </svg>
              </div>
            </div>
          )}
          {!mobile && settled && layout?.connector && (
            <svg className="gp-connector" data-testid="guide-pointer-connector" data-guide-connector="" aria-hidden width="100%" height="100%">
              <path d={`M${layout.connector.from.x} ${layout.connector.from.y} Q${layout.connector.ctrl.x} ${layout.connector.ctrl.y} ${layout.connector.to.x} ${layout.connector.to.y}`} />
              <circle cx={layout.connector.to.x} cy={layout.connector.to.y} r="2.5" />
            </svg>
          )}
          <div ref={bubbleRef} className={mobile ? 'gp-bubble gp-sheet' : 'gp-bubble'} role="dialog" aria-modal="false" aria-labelledby={`gp-title-${step.id}`} aria-describedby={`gp-body-${step.id}`}
            data-testid="guide-pointer-bubble" data-detached={layout?.detached ? 'true' : 'false'} data-card-clear={layout?.cardClear === false ? 'false' : 'true'} data-placement={mobile ? 'sheet' : layout?.placement ?? 'bottom'} data-ready={ready ? 'true' : 'false'}
            onMouseEnter={() => hover(true)} onMouseLeave={() => hover(false)}
            style={mobile ? { bottom: sheetBottom + 8 } : { transform: layout ? `translate(${layout.bubble.x}px, ${layout.bubble.y}px)` : 'translate(-9999px, 0)' }}>
            {!mobile && !layout?.detached && <span className="gp-tail" aria-hidden style={layout && (layout.placement === 'left' || layout.placement === 'right') ? { top: layout.tail } : { left: layout?.tail ?? 20 }} />}
            <div className="gp-head">
              <p id={`gp-title-${step.id}`} ref={titleRef} tabIndex={-1} className="gp-title" data-testid="guide-pointer-title">{step.title}</p>
              <div className="gp-head-tools">
                {onPlayToggle && (
                  <button type="button" className="gp-play" onClick={() => cb.current.onPlayToggle?.()} aria-pressed={playing} aria-label={playing ? 'Pause tour' : 'Play tour'} data-testid="guide-pointer-play">
                    {playing ? <Pause size={13} aria-hidden /> : <Play size={13} aria-hidden />}
                    {playing && !hovered && settled && !busy && <span className="gp-play-meter" aria-hidden style={{ animationDuration: `${autoDelay}ms` }} key={`${step.id}-m`} />}
                  </button>
                )}
                <button type="button" className="gp-close" onClick={close} aria-label="Close guide" data-testid="guide-pointer-close"><X size={15} aria-hidden /></button>
              </div>
            </div>
            <p id={`gp-body-${step.id}`} className="gp-body" data-testid="guide-pointer-body">
              <span className="sr-only">{step.body}</span>
              {words.map((w, i) => (
                <span key={`${step.id}-${i}`} aria-hidden className="gp-word" style={{ animationDelay: `${Math.round(i * per)}ms` }}>{w}{i < words.length - 1 ? ' ' : ''}</span>
              ))}
            </p>
            {related && related.length > 0 && (
              <div className="gp-related" data-testid="guide-pointer-related">
                {related.map((r) => (
                  <button key={r.id} type="button" className="gp-rel" onClick={r.onSelect} data-testid={`guide-pointer-related-${r.id}`}>{r.label}</button>
                ))}
              </div>
            )}
            <div className="gp-foot">
              <span className="gp-count" data-testid="guide-pointer-count">{stepIndex + 1} of {stepCount}</span>
              <div className="gp-btns">
                <button type="button" className="gp-btn" onClick={() => cb.current.onBack?.()} disabled={!onBack || busy} data-testid="guide-pointer-back">Back</button>
                <button type="button" className="gp-btn gp-btn-next" onClick={next} disabled={!settled || busy || exiting} data-testid="guide-pointer-next">{nextLabel}</button>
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
