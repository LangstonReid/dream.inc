import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react';
import { createPortal } from 'react-dom';
import { Pause, Play, X } from 'lucide-react';
import type { Beat } from './walkthrough-data';
import {
  CURSOR_H, CURSOR_W, HOTSPOT, TRAVEL_MS, aimPoint, chooseDock, dockRect, needsBottomReserve, queryVisible, readViewport, rectOf,
  resolveSection, focusTarget, safeArea, scrollDelta, scrollParent, travelPoint, waitStable, type Dock, type Point, type Rect,
} from './walkthrough-geometry';
import './walkthrough.css';

export type StageControl = { next: () => void };
export type StageRelated = { id: string; label: string; onSelect: () => void };
export type StageProps = {
  beatKey: string; beat: Beat; beatIndex: number; beatCount: number; stepId: string;
  label: string; chapters: string[]; chapterIndex: number; stepIndex: number; stepCount: number; fits: string;
  detached: boolean; transitioning: boolean; pageKey: string; paused: boolean; playing: boolean;
  onNext: () => void; onBack?: () => void; onSkip: () => void; onResume: () => void; onPlayToggle: () => void; onHover?: (v: boolean) => void;
  onPinRow?: (row: HTMLElement) => void; related?: StageRelated[]; nextLabel?: string; control: MutableRefObject<StageControl | null>;
  onRecoverClick: () => boolean;
};
type Phase = 'seeking' | 'scrolling' | 'travelling' | 'settled' | 'acting' | 'missing' | 'detached';

/** Shared across mounts and routes so the cursor carries on from where it was. */
let lastPos: Point | null = null;
const AUTOPLAY_MS = 5000;
const cursorSrc = `${import.meta.env.BASE_URL}images/demo-guide-cursor.png`;
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const isMobile = () => typeof window !== 'undefined' && window.innerWidth < 768;
const isField = (n: Element | null) => !!n && n.matches('input, textarea, select, [contenteditable="true"]');

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, value); else el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

export function WalkthroughStage(p: StageProps) {
  const { beat } = p;
  const [phase, setPhase] = useState<Phase>('seeking');
  const [section, setSection] = useState<Rect | null>(null);
  const [dock, setDock] = useState<Dock>('bottom-right');
  const [box, setBox] = useState<Rect | null>(null);
  const [ripple, setRipple] = useState<{ p: Point; k: number } | null>(null);
  const [press, setPress] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [mobile, setMobile] = useState(isMobile);
  const [usingFallback, setUsingFallback] = useState(false);

  const widgetRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const destRef = useRef<Point | null>(null);
  const phaseRef = useRef<Phase>('seeking');
  const sectionStepRef = useRef('');
  const pageRef = useRef(p.pageKey);
  const fadeArrival = useRef(false);
  const fadeStarted = useRef(0);
  const bindingRun = useRef(0);
  const alive = useRef(true);
  const done = useRef(false);
  const timers = useRef<number[]>([]);
  const rafs = useRef<number[]>([]);
  const cb = useRef(p);
  cb.current = p;
  phaseRef.current = phase;
  const action = usingFallback ? 'point' : beat.action ?? 'point';

  const later = (fn: () => void, ms: number) => { const id = window.setTimeout(() => { if (alive.current) fn(); }, ms); timers.current.push(id); };
  const frame = (fn: () => void) => { const id = requestAnimationFrame(() => { if (alive.current) fn(); }); rafs.current.push(id); };
  const clearAll = () => { timers.current.forEach(clearTimeout); rafs.current.forEach(cancelAnimationFrame); timers.current = []; rafs.current = []; };
  const placeCursor = (pt: Point) => {
    lastPos = pt;
    if (cursorRef.current) cursorRef.current.style.transform = `translate3d(${pt.x - HOTSPOT.x}px, ${pt.y - HOTSPOT.y}px, 0)`;
  };
  const bindTarget = (el: HTMLElement | null) => {
    targetRef.current?.removeAttribute('data-guide-cursor-target');
    targetRef.current = el;
    el?.setAttribute('data-guide-cursor-target', 'true');
  };
  useLayoutEffect(() => {
    if (lastPos) placeCursor(lastPos);
    // Restore the last transform before the first paint, never at the window origin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const widgetSize = () => ({ w: widgetRef.current?.offsetWidth ?? 360, h: widgetRef.current?.offsetHeight ?? 260 });

  const parkPoint = (vp = readViewport(), d: Dock = dock): Point => {
    const { w, h } = widgetSize();
    const r = dockRect(d, vp, w, h);
    return { x: d.endsWith('right') ? r.left - CURSOR_W - 14 : r.left + r.width + 14, y: r.top + 18 };
  };

  /** Recompute ring, dock and cursor destination from live DOM. */
  const update = (moveCursor: boolean) => {
    const vp = readViewport(), m = isMobile();
    setMobile(m);
    const { w, h } = widgetSize();
    // Font loading, sheet wrapping and related answers can change the available space after mount.
    if (targetRef.current?.isConnected) sectionRef.current = resolveSection(targetRef.current, beat.section, vp, h);
    const t = targetRef.current?.isConnected ? rectOf(targetRef.current) : null;
    const s = sectionRef.current?.isConnected ? rectOf(sectionRef.current) : null;
    const aim = t ? aimPoint(t, targetRef.current) : null;
    destRef.current = aim;
    const d = chooseDock(vp, w, h, s, t, m ? null : aim, m);
    setDock(d); setSection(s); setBox(dockRect(d, vp, w, h));
    const root = document.documentElement;
    root.style.setProperty('--wt-sheet-h', `${m ? Math.ceil(h) : 0}px`);
    if (moveCursor && !m) {
      if (cb.current.paused) placeCursor(parkPoint(vp, d));
      else if (aim) placeCursor(aim);
    }
  };

  const travel = () => {
    update(false);
    const to = destRef.current;
    if (!to || isMobile()) { setPhase('settled'); return; }
    if (cb.current.paused) { placeCursor(parkPoint()); setPhase('settled'); return; }
    if (fadeArrival.current) {
      // Finish fading at the old position before placing the hidden cursor at the new target.
      const remaining = reducedMotion() ? 0 : Math.max(0, 260 - (performance.now() - fadeStarted.current));
      later(() => {
        update(false);
        if (destRef.current) placeCursor(destRef.current);
        fadeArrival.current = false;
        frame(() => setPhase('settled'));
      }, remaining);
      return;
    }
    const pill = document.querySelector('[data-tour="guide-origin"]');
    const from = lastPos ?? (pill ? { x: rectOf(pill).left + 20, y: rectOf(pill).top } : { x: window.innerWidth - 60, y: window.innerHeight - 60 });
    if (reducedMotion() || Math.hypot(to.x - from.x, to.y - from.y) < 2) { placeCursor(to); setPhase('settled'); return; }
    setPhase('travelling');
    const start = performance.now();
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / TRAVEL_MS);
      placeCursor(travelPoint(from, destRef.current ?? to, t));
      if (t < 1) frame(tick); else { placeCursor(destRef.current ?? to); setPhase('settled'); }
    };
    frame(tick);
  };

  useEffect(() => {
    const run = ++bindingRun.current;
    alive.current = true; done.current = false; bindTarget(null); sectionRef.current = null;
    if (p.transitioning || pageRef.current !== p.pageKey) {
      if (!fadeArrival.current) fadeStarted.current = performance.now();
      fadeArrival.current = true;
    }
    pageRef.current = p.pageKey;
    let raised: { node: HTMLElement; bottom: string } | undefined;
    const restoreRaised = () => { if (raised) raised.node.style.bottom = raised.bottom; };
    setRipple(null); setPress(false); setUsingFallback(false);
    if (sectionStepRef.current !== p.stepId) setSection(null);
    sectionStepRef.current = p.stepId;
    const reduce = reducedMotion();
    document.documentElement.classList.add('wt-active');
    if (p.detached) {
      setPhase('detached');
      frame(() => { update(false); if (!isMobile()) placeCursor(parkPoint()); });
      return () => { alive.current = false; clearAll(); };
    }
    setPhase('seeking');
    if (p.transitioning) return () => { alive.current = false; clearAll(); };
    let tries = 0;
    let observeTargets = () => {};
    const look = () => {
      let el = queryVisible(beat.target), fb = false;
      // A result badge is never a substitute for a real click target.
      if (!el && beat.action !== 'click' && beat.fallback && tries > 6) { el = queryVisible(beat.fallback); fb = !!el; }
      if (!el || (beat.action === 'click' && el.matches(':disabled,[aria-disabled="true"]'))) {
        if (++tries < 30) later(look, 120);
        else if (beat.action !== 'click' || !cb.current.onRecoverClick()) { bindTarget(null); setSection(null); setPhase('missing'); }
        return;
      }
      if ((beat.action ?? 'point') === 'point' || fb) el = focusTarget(el);
      // Fixed invitation actions cannot be scrolled. Keep the real footer above the mobile sheet.
      if (isMobile()) for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
        const cs = getComputedStyle(n), r = n.getBoundingClientRect();
        if (cs.position === 'fixed' && cs.bottom !== 'auto' && r.bottom >= innerHeight - 12 && r.height < innerHeight / 3) {
          document.documentElement.style.setProperty('--wt-sheet-h', `${widgetSize().h}px`);
          raised = { node: n, bottom: n.style.bottom };
          n.style.bottom = 'calc(var(--wt-sheet-h, 0px) + 28px)';
          break;
        }
      }
      bindTarget(el); setUsingFallback(fb);
      if (beat.pinRow) { const row = el.closest<HTMLElement>('[data-tour="guide-match-row"]'); if (row) cb.current.onPinRow?.(row); }
      const vp = readViewport();
      const m = isMobile();
      const { w, h } = widgetSize();
      const sec = resolveSection(el, beat.section, vp, h);
      sectionRef.current = sec;
      observeTargets();
      const s = rectOf(sec), t = rectOf(el);
      const reserve = needsBottomReserve(s, vp, { w, h }, m) ? h + 12 : 0;
      document.documentElement.style.setProperty('--wt-reserve', `${reserve}px`);
      document.documentElement.classList.toggle('wt-reserving', reserve > 0);
      const delta = scrollDelta(s, t, safeArea(vp, reserve));
      if (Math.abs(delta) > 2) {
        setPhase('scrolling');
        const sp = scrollParent(sec);
        (sp ?? window).scrollBy({ top: delta, behavior: reduce ? 'auto' : 'smooth' });
        waitStable(() => rectOf(sec), travel, reduce, frame);
      } else frame(travel);
    };
    const onMove = () => frame(() => {
      if (run !== bindingRun.current) return;
      const ph = phaseRef.current;
      if (ph === 'travelling' || ph === 'scrolling' || ph === 'seeking') { if (ph === 'travelling') update(false); return; }
      // A successful click can intentionally replace its button with the result.
      // Let that action finish before the next beat binds its outcome target.
      if (ph === 'acting') { update(false); return; }
      if (targetRef.current && !targetRef.current.isConnected) {
        let again = queryVisible(beat.target) ?? (beat.action !== 'click' && beat.fallback ? queryVisible(beat.fallback) : null);
        if (again && (beat.action ?? 'point') === 'point') again = focusTarget(again);
        if (again) { bindTarget(again); sectionRef.current = resolveSection(again, beat.section, readViewport(), widgetSize().h); observeTargets(); }
        else if (beat.action === 'click') {
          bindTarget(null); setSection(null); setPhase('missing'); cb.current.onRecoverClick(); return;
        }
      }
      update(true);
    });
    const mo = new MutationObserver(onMove);
    mo.observe(document.body, { childList: true, subtree: true });
    const ro = new ResizeObserver(onMove);
    observeTargets = () => {
      if (targetRef.current) ro.observe(targetRef.current);
      if (sectionRef.current) ro.observe(sectionRef.current);
    };
    if (widgetRef.current) ro.observe(widgetRef.current);
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    window.visualViewport?.addEventListener('resize', onMove);
    look();
    document.fonts?.ready.then(() => { if (alive.current && run === bindingRun.current) onMove(); });
    return () => {
      alive.current = false; clearAll(); bindTarget(null); restoreRaised(); mo.disconnect(); ro.disconnect();
      window.removeEventListener('scroll', onMove, true); window.removeEventListener('resize', onMove);
      window.visualViewport?.removeEventListener('resize', onMove);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.beatKey, p.detached, p.transitioning, p.pageKey, beat.target, beat.section, beat.fallback, beat.action]);

  useEffect(() => () => {
    const r = document.documentElement;
    r.classList.remove('wt-active', 'wt-reserving'); r.style.removeProperty('--wt-reserve'); r.style.removeProperty('--wt-sheet-h');
  }, []);

  // Manual pause moves the cursor aside; resume is handled by the controller restarting the beat.
  useEffect(() => { if (phaseRef.current === 'settled' || phaseRef.current === 'detached') frame(() => update(true)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [p.paused]);
  useLayoutEffect(() => { update(false); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [beat.body, p.related?.length, p.paused]);
  useEffect(() => {
    if ((phase === 'settled' || phase === 'missing' || phase === 'detached') && !isField(document.activeElement)) titleRef.current?.focus({ preventScroll: true });
  }, [phase, p.beatKey]);

  const next = () => {
    if (done.current || p.transitioning || ['acting', 'seeking', 'scrolling', 'travelling'].includes(phase)) return;
    const el = targetRef.current;
    const ready = phase === 'settled' && !p.paused && !!el?.isConnected;
    if (action === 'click' && !p.paused && (!ready || el?.matches(':disabled,[aria-disabled="true"]'))) {
      if (!cb.current.onRecoverClick()) { bindTarget(null); setSection(null); setPhase('missing'); }
      return;
    }
    if (action === 'point' || !ready || !el) { done.current = true; cb.current.onNext(); return; }
    const reduce = reducedMotion();
    if (el.matches(':disabled,[aria-disabled="true"]')) { done.current = true; cb.current.onNext(); return; }
    setPhase('acting');
    const aim = destRef.current ?? aimPoint(rectOf(el), el);
    if (action === 'click') {
      if (!reduce) { setPress(true); setRipple({ p: aim, k: Date.now() }); }
      later(() => {
        setPress(false);
        const cur = queryVisible(beat.target);
        if (!cur || cur.matches(':disabled,[aria-disabled="true"]')) {
          if (!cb.current.onRecoverClick()) { bindTarget(null); setSection(null); setPhase('missing'); }
          return;
        }
        cur.click();
        later(() => { done.current = true; cb.current.onNext(); }, reduce ? 120 : 460);
      }, reduce ? 0 : 220);
      return;
    }
    const field = (el.matches('input, textarea') ? el : el.querySelector('input, textarea')) as HTMLInputElement | HTMLTextAreaElement | null;
    const text = beat.text ?? '';
    if (!field) { done.current = true; cb.current.onNext(); return; }
    if (!reduce) { setPress(true); later(() => setPress(false), 180); }
    field.focus({ preventScroll: true });
    if (reduce) { setNativeValue(field, text); later(() => { done.current = true; cb.current.onNext(); }, 400); return; }
    setNativeValue(field, '');
    let i = 0;
    const one = () => { i += 1; setNativeValue(field, text.slice(0, i)); if (i < text.length) later(one, 26); else later(() => { done.current = true; cb.current.onNext(); }, 700); };
    later(one, 120);
  };
  const nextRef = useRef(next);
  nextRef.current = next;
  useEffect(() => { p.control.current = { next: () => nextRef.current() }; return () => { p.control.current = null; }; });

  useEffect(() => {
    if (!p.playing || p.paused || hovered || (phase !== 'settled' && phase !== 'missing')) return;
    const id = window.setTimeout(() => { if (alive.current) nextRef.current(); }, AUTOPLAY_MS);
    return () => clearTimeout(id);
  }, [p.playing, p.paused, hovered, phase, p.beatKey]);

  if (typeof document === 'undefined') return null;
  const hover = (v: boolean) => { setHovered(v); cb.current.onHover?.(v); };
  const ringOn = !!section && !p.detached && !p.transitioning && phase !== 'missing';
  const pad = 8;
  const missing = phase === 'missing';
  const title = missing ? 'This part is not showing yet' : beat.title;
  const body = missing ? 'The page has not drawn this section. You can carry on with the tour.' : p.detached ? 'You are exploring on your own. Resume when you want to pick up the tour here.' : beat.body;

  return createPortal(
    <div className="wt-layer" data-guide-ui="" data-testid="guide-pointer-layer" data-phase={phase} data-step-id={p.stepId} data-beat={p.beatIndex}
      data-beat-count={p.beatCount} data-beat-id={beat.id} data-action={action} data-mobile={mobile ? 'true' : 'false'} data-dock={dock} data-paused={p.paused ? 'true' : 'false'}>
      {ringOn && section && (
        <div className="wt-section" data-testid="guide-section-ring" aria-hidden
          style={{ transform: `translate3d(${section.left - pad}px, ${section.top - pad}px, 0)`, width: section.width + pad * 2, height: section.height + pad * 2 }} />
      )}
      {ripple && !mobile && <span key={ripple.k} className="wt-ripple" data-testid="guide-pointer-ripple" aria-hidden style={{ left: ripple.p.x, top: ripple.p.y }} />}
      {!mobile && (
        <div ref={cursorRef} className="wt-cursor" data-testid="guide-cursor" aria-hidden data-press={press ? 'true' : 'false'}
          data-state={p.paused || p.detached ? 'aside' : phase === 'travelling' ? 'moving' : 'still'}
          style={{ width: CURSOR_W, height: CURSOR_H, opacity: !p.transitioning && ['travelling', 'settled', 'acting', 'detached'].includes(phase) ? undefined : 0 }}>
          <div className="wt-bob"><img src={cursorSrc} alt="" width={CURSOR_W} height={CURSOR_H} draggable={false} /></div>
        </div>
      )}
      <div ref={widgetRef} className="wt-widget" role="dialog" aria-modal="false" aria-labelledby={`wt-title-${p.stepId}`} aria-describedby={`wt-body-${p.stepId}`}
        data-testid="guide-widget" data-dock={dock} data-ready={box ? 'true' : 'false'} onMouseEnter={() => hover(true)} onMouseLeave={() => hover(false)}
        style={box && dock !== 'sheet' ? { transform: `translate3d(${box.left}px, ${box.top}px, 0)` } : undefined}>
        {p.chapters.length > 1 && (
          <ol className="wt-chapters" aria-label="Chapters" data-testid="guide-chapters">
            {p.chapters.map((c, i) => <li key={c} data-on={i === p.chapterIndex ? 'true' : 'false'} data-done={i < p.chapterIndex ? 'true' : 'false'} aria-current={i === p.chapterIndex ? 'step' : undefined}>{c}</li>)}
          </ol>
        )}
        <div className="wt-meta">
          <span className="wt-label">{p.label}</span>
          <span className="wt-count" data-testid="guide-pointer-count">{p.stepIndex + 1} of {p.stepCount}</span>
        </div>
        <div className="wt-progress" aria-hidden>
          {Array.from({ length: p.stepCount }, (_, i) => <span key={i} data-on={i < p.stepIndex ? 'done' : i === p.stepIndex ? 'now' : 'no'}>
            {i === p.stepIndex && p.beatCount > 1 && <i style={{ transform: `scaleX(${(p.beatIndex + 1) / p.beatCount})` }} />}
          </span>)}
        </div>
        <h2 id={`wt-title-${p.stepId}`} ref={titleRef} tabIndex={-1} className="wt-title" data-testid="guide-pointer-title" key={`t-${p.beatKey}`}>{title}</h2>
        <p id={`wt-body-${p.stepId}`} className="wt-body" data-testid="guide-pointer-body" aria-live="polite" key={`b-${p.beatKey}`}>{body}</p>
        {p.fits && <p className="wt-fits" data-testid="guide-fits"><span>Where this fits:</span> {p.fits}</p>}
        {p.related && p.related.length > 0 && (
          <div className="wt-related" data-testid="guide-pointer-related">
            <p className="wt-label">Related</p>
            {p.related.map((r) => <button key={r.id} type="button" onClick={r.onSelect} data-testid={`guide-pointer-related-${r.id}`}>{r.label}</button>)}
          </div>
        )}
        {(p.paused || p.detached) && (
          <button type="button" className="wt-resume" onClick={() => cb.current.onResume()} data-testid="guide-pointer-resume"><Play size={14} aria-hidden />Resume tour</button>
        )}
        <div className="wt-foot">
          <button type="button" className="wt-btn" onClick={() => cb.current.onBack?.()} disabled={!p.onBack || phase === 'acting'} data-testid="guide-pointer-back">Back</button>
          <button type="button" className="wt-skip" onClick={() => { clearAll(); cb.current.onSkip(); }} data-testid="guide-pointer-close">Skip tour</button>
          <button type="button" className="wt-play" onClick={() => cb.current.onPlayToggle()} aria-pressed={p.playing} aria-label={p.playing ? 'Pause tour' : 'Play tour'} data-testid="guide-pointer-play" disabled={p.detached}>
            {p.playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
            {p.playing && !hovered && !p.paused && phase === 'settled' && <span className="wt-meter" key={`m-${p.beatKey}`} style={{ animationDuration: `${AUTOPLAY_MS}ms` }} aria-hidden />}
          </button>
          <button type="button" className="wt-btn wt-next" onClick={next} disabled={p.detached || p.transitioning || phase === 'acting' || phase === 'seeking' || phase === 'scrolling' || phase === 'travelling'} data-testid="guide-pointer-next">{p.nextLabel ?? 'Next'}</button>
        </div>
        <button type="button" className="wt-x" onClick={() => { clearAll(); cb.current.onSkip(); }} aria-label="Close guide" data-testid="guide-widget-close"><X size={15} aria-hidden /></button>
      </div>
    </div>,
    document.body,
  );
}
