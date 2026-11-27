import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react';
import { createPortal } from 'react-dom';
import type { Beat, Via } from './walkthrough-data';
import {
  CURSOR_H, CURSOR_W, HOTSPOT, TRAVEL_MS, aimPoint, chooseDock, dockRect, needsBottomReserve, queryVisible, readViewport, rectOf,
  resolveSection, focusTarget, safeArea, scrollDelta, scrollParent, travelPoint, waitStable, type Dock, type Point, type Rect,
} from './walkthrough-geometry';
import { dragPoint, fillMark, markRects, resolveMark, type MarkRect, type ResolvedMark } from './walkthrough-highlight';
import { WalkthroughWidget, type StageRelated } from './walkthrough-widget';
import './walkthrough.css';

export type { StageRelated };
export type StageControl = { next: () => void };
export type StageProps = {
  beatKey: string; beat: Beat; beatIndex: number; beatCount: number; stepId: string;
  label: string; chapters: string[]; chapterIndex: number; stepIndex: number; stepCount: number; fits: string;
  detached: boolean; transitioning: boolean; pageKey: string; paused: boolean; playing: boolean;
  onNext: () => void; onBack?: () => void; onSkip: () => void; onResume: () => void; onPlayToggle: () => void; onHover?: (v: boolean) => void;
  onPinRow?: (row: HTMLElement) => void; related?: StageRelated[]; nextLabel?: string; control: MutableRefObject<StageControl | null>;
  onRecoverClick: () => boolean;
  /** The real element that leads forward: the next beat's `via` or the next stop's `via`. Next presses it. */
  exitVia?: Via; onViaClick?: () => void; navMode?: string;
};
type Phase = 'seeking' | 'scrolling' | 'travelling' | 'arriving' | 'settled' | 'dragging' | 'acting' | 'missing' | 'detached';
type Spec = { target: string; section?: string; fallback?: string; point: boolean; pinRow?: boolean };
type Shown = { title: string; body: string; phrase?: string };
type Marks = { rects: MarkRect[]; on: boolean; fade: boolean } | null;

/** Shared across mounts and routes so the cursor carries on from where it was. */
let lastPos: Point | null = null;
/** Set just before a real nav click so the next page glides in from the clicked link instead of fading. */
let glideFromClick = false;
export const AUTOPLAY_MS = 7000;
export const ARRIVE_MS = 500;
export const DRAG_MS = 900;
export const HOVER_MS = 500;
const cursorSrc = `${import.meta.env.BASE_URL}images/demo-guide-cursor.png?v=199x321`;
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const isMobile = () => typeof window !== 'undefined' && window.innerWidth < 768;
const isField = (n: Element | null) => !!n && n.matches('input, textarea, select, [contenteditable="true"]');
const blocked = (el: Element) => el.matches(':disabled,[aria-disabled="true"]');

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, value); else el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
const beatSpec = (b: Beat): Spec => ({ target: b.target, section: b.section, fallback: b.fallback, point: b.action !== 'type', pinRow: b.pinRow });
/** Widget copy for a beat. With a resolved mark, `{mark}` becomes the exact phrase found on the page. */
const beatText = (b: Beat, m: ResolvedMark | null = null): Shown => ({ title: b.title, body: fillMark(b.body, b.highlight, m), phrase: m?.phrase });

export function WalkthroughStage(p: StageProps) {
  const { beat } = p;
  const [phase, setPhase] = useState<Phase>('seeking');
  const [boundKey, setBoundKey] = useState('');
  const [section, setSection] = useState<Rect | null>(null);
  const [dock, setDock] = useState<Dock>('bottom-right');
  const [box, setBox] = useState<Rect | null>(null);
  const [ripple, setRipple] = useState<{ p: Point; k: number } | null>(null);
  const [press, setPress] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [mobile, setMobile] = useState(isMobile);
  const [shown, setShown] = useState<Shown>(() => beatText(beat));
  const [outcome, setOutcome] = useState(false);
  const [marks, setMarks] = useState<Marks>(null);
  const [navMiss, setNavMiss] = useState(false);

  const widgetRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const specRef = useRef<Spec>(beatSpec(beat));
  const markEl = useRef<{ el: HTMLElement; match?: string } | null>(null);
  const restAtDrag = useRef(false);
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
  const lookRef = useRef<(s: Spec, arrived: () => void) => void>(() => {});
  const cb = useRef(p);
  cb.current = p;
  phaseRef.current = phase;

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const widgetSize = () => ({ w: widgetRef.current?.offsetWidth ?? 360, h: widgetRef.current?.offsetHeight ?? 260 });
  const parkPoint = (vp = readViewport(), d: Dock = dock): Point => {
    const { w, h } = widgetSize();
    const r = dockRect(d, vp, w, h);
    return { x: d.endsWith('right') ? r.left - CURSOR_W - 14 : r.left + r.width + 14, y: r.top + 18 };
  };
  const remark = () => {
    const m = markEl.current;
    if (!m?.el.isConnected) return;
    const fresh = markRects(m.el, m.match, DRAG_MS);
    setMarks((cur) => cur && { ...cur, rects: fresh.map((r, i) => ({ ...r, dur: cur.rects[i]?.dur ?? 0, delay: cur.rects[i]?.delay ?? 0 })) });
    return fresh;
  };

  /** Recompute ring, dock, markers and cursor destination from live DOM. */
  const update = (moveCursor: boolean) => {
    const vp = readViewport(), m = isMobile();
    setMobile(m);
    const { w, h } = widgetSize();
    const spec = specRef.current;
    if (targetRef.current?.isConnected) sectionRef.current = resolveSection(targetRef.current, spec.section, vp, h);
    const t = targetRef.current?.isConnected ? rectOf(targetRef.current) : null;
    const s = sectionRef.current?.isConnected ? rectOf(sectionRef.current) : null;
    const aim = t ? aimPoint(t, targetRef.current) : null;
    destRef.current = aim;
    const d = chooseDock(vp, w, h, s, t, m ? null : aim, m);
    setDock(d); setSection(s); setBox(dockRect(d, vp, w, h));
    document.documentElement.style.setProperty('--wt-sheet-h', `${m ? Math.ceil(h) : 0}px`);
    const fresh = remark();
    if (moveCursor && !m) {
      if (cb.current.paused) placeCursor(parkPoint(vp, d));
      else if (restAtDrag.current && fresh?.length) placeCursor(dragPoint(fresh, 1));
      else if (aim) placeCursor(aim);
    }
  };

  /** Glide the cursor with ease-in-out. Mobile has no cursor, so it completes at once. */
  const glide = (to: () => Point | null, then: () => void, ms = TRAVEL_MS) => {
    if (isMobile()) { then(); return; }
    const pill = document.querySelector('[data-tour="guide-origin"]');
    const from = lastPos ?? (pill ? { x: rectOf(pill).left + 20, y: rectOf(pill).top } : { x: innerWidth - 60, y: innerHeight - 60 });
    const first = to();
    if (!first) { then(); return; }
    if (reducedMotion() || Math.hypot(first.x - from.x, first.y - from.y) < 2) { placeCursor(first); then(); return; }
    const start = performance.now();
    const tick = () => {
      const k = Math.min(1, (performance.now() - start) / ms);
      const dest = to() ?? first;
      placeCursor(travelPoint(from, dest, k));
      if (k < 1) frame(tick); else { placeCursor(dest); then(); }
    };
    frame(tick);
  };

  /** Arrival pause, then the widget text changes. Text never swaps while the cursor is moving. */
  const arrive = (text: Shown, after?: () => void) => {
    setPhase('arriving');
    later(() => { setShown(text); setPhase('settled'); after?.(); }, reducedMotion() ? 0 : ARRIVE_MS);
  };

  /** Press and drag across the real text while purple markers grow behind it. */
  const drag = (r: ResolvedMark) => {
    const { el, match } = r;
    el.setAttribute('data-guide-mark-target', 'true');
    markEl.current = { el, match };
    // Re-anchor and scroll the real words into the clear area before drawing the marker.
    // A value's heading and its words need not share the same container.
    const begin = () => {
    const rects = markRects(el, match, DRAG_MS);
    if (!rects.length) { setPhase('settled'); return; }
    const reduce = reducedMotion();
    setMarks({ rects, on: reduce, fade: false });
    if (reduce) { setPhase('settled'); return; }
    frame(() => frame(() => setMarks((m) => m && { ...m, on: true })));
    if (isMobile()) { setPhase('settled'); return; }
    setPhase('dragging');
    glide(() => dragPoint(rects, 0), () => {
      setPress(true);
      const start = performance.now();
      const live = () => markRects(el, match, DRAG_MS);
      const tick = () => {
        const k = Math.min(1, (performance.now() - start) / DRAG_MS);
        placeCursor(dragPoint(live(), k));
        if (k < 1) frame(tick); else {
          setPress(false); restAtDrag.current = false;
          // Rest below the text block, keeping the arrow body off the following words.
          glide(() => targetRef.current ? aimPoint(rectOf(targetRef.current), targetRef.current) : null, () => setPhase('settled'));
        }
      };
      frame(tick);
    }, 420);
    };
    if (targetRef.current === el) begin();
    else {
      setPhase('scrolling');
      lookRef.current({ target: '[data-guide-mark-target="true"]', section: cb.current.beat.section, point: false }, begin);
    }
  };

  const fadeMarks = () => {
    markEl.current?.el.removeAttribute('data-guide-mark-target');
    markEl.current = null; restAtDrag.current = false;
    setMarks((m) => m && { ...m, fade: true });
    window.setTimeout(() => setMarks((m) => (m?.fade ? null : m)), 280);
  };

  const missing = () => { bindTarget(null); setSection(null); setPhase('missing'); };

  useEffect(() => {
    const run = ++bindingRun.current;
    setBoundKey(p.beatKey);
    alive.current = true; done.current = false; bindTarget(null); sectionRef.current = null;
    if (!glideFromClick && (p.transitioning || pageRef.current !== p.pageKey)) {
      if (!fadeArrival.current) fadeStarted.current = performance.now();
      fadeArrival.current = true;
    }
    if (!p.transitioning) glideFromClick = false;
    pageRef.current = p.pageKey;
    let raised: { node: HTMLElement; bottom: string } | undefined;
    const restoreRaised = () => { if (raised) raised.node.style.bottom = raised.bottom; };
    setRipple(null); setPress(false); setOutcome(false); setNavMiss(false); fadeMarks();
    specRef.current = beatSpec(beat);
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

    let observeTargets = () => {};
    /** Find, scroll to and travel to a target, then call `arrived`. Used for beats and outcomes. */
    const look = (spec: Spec, arrived: () => void) => {
      specRef.current = spec;
      let tries = 0;
      const attempt = () => {
        if (run !== bindingRun.current) return;
        let el = queryVisible(spec.target), fb = false;
        if (!el && spec.fallback && tries > 6) { el = queryVisible(spec.fallback); fb = !!el; }
        if (!el) { if (++tries < 30) later(attempt, 120); else missing(); return; }
        if (spec.point || fb) el = focusTarget(el);
        if (isMobile()) for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
          const cs = getComputedStyle(n), r = n.getBoundingClientRect();
          if (cs.position === 'fixed' && cs.bottom !== 'auto' && r.bottom >= innerHeight - 12 && r.height < innerHeight / 3) {
            document.documentElement.style.setProperty('--wt-sheet-h', `${widgetSize().h}px`);
            raised = { node: n, bottom: n.style.bottom };
            n.style.bottom = 'calc(var(--wt-sheet-h, 0px) + 28px)';
            break;
          }
        }
        bindTarget(el);
        if (spec.pinRow) { const row = el.closest<HTMLElement>('[data-tour="guide-match-row"]'); if (row) cb.current.onPinRow?.(row); }
        const vp = readViewport(), m = isMobile(), { w, h } = widgetSize();
        const sec = resolveSection(el, spec.section, vp, h);
        sectionRef.current = sec;
        observeTargets();
        const s = rectOf(sec), t = rectOf(el);
        const reserve = needsBottomReserve(s, vp, { w, h }, m) ? h + 12 : 0;
        document.documentElement.style.setProperty('--wt-reserve', `${reserve}px`);
        document.documentElement.classList.toggle('wt-reserving', reserve > 0);
        const delta = scrollDelta(s, t, safeArea(vp, reserve));
        const go = () => travel(arrived);
        if (Math.abs(delta) > 2) {
          setPhase('scrolling');
          (scrollParent(sec) ?? window).scrollBy({ top: delta, behavior: reduce ? 'auto' : 'smooth' });
          waitStable(() => rectOf(sec), go, reduce, frame);
        } else frame(go);
      };
      attempt();
    };
    lookRef.current = look;

    const travel = (arrived: () => void) => {
      update(false);
      if (!destRef.current || isMobile()) { arrived(); return; }
      if (cb.current.paused) { placeCursor(parkPoint()); setShown(beatText(cb.current.beat, cb.current.beat.highlight ? resolveMark(cb.current.beat.highlight) : null)); setPhase('settled'); return; }
      if (fadeArrival.current) {
        // Finish fading at the old position before placing the hidden cursor at the new target.
        const remaining = reduce ? 0 : Math.max(0, 260 - (performance.now() - fadeStarted.current));
        later(() => { update(false); if (destRef.current) placeCursor(destRef.current); fadeArrival.current = false; frame(arrived); }, remaining);
        return;
      }
      setPhase('travelling');
      glide(() => destRef.current, arrived);
    };

    const onMove = () => frame(() => {
      if (run !== bindingRun.current) return;
      const ph = phaseRef.current;
      if (ph === 'travelling' || ph === 'dragging' || ph === 'acting') { update(false); return; }
      if (ph === 'scrolling' || ph === 'seeking' || ph === 'arriving') return;
      if (targetRef.current && !targetRef.current.isConnected) {
        const spec = specRef.current;
        let again = queryVisible(spec.target) ?? (spec.fallback ? queryVisible(spec.fallback) : null);
        if (again && spec.point) again = focusTarget(again);
        if (again) { bindTarget(again); sectionRef.current = resolveSection(again, spec.section, readViewport(), widgetSize().h); observeTargets(); }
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
    const initialMark = beat.highlight ? resolveMark(beat.highlight) : null;
    let initialSpec = beatSpec(beat);
    if (initialMark) {
      initialMark.el.setAttribute('data-guide-mark-target', 'true');
      markEl.current = { el: initialMark.el, match: initialMark.match };
      initialSpec = { ...initialSpec, target: '[data-guide-mark-target="true"]', point: false };
    }
    look(initialSpec, () => {
      // Resolve the phrase from the live page as the cursor arrives, so the widget only marks text that is really there.
      const b = cb.current.beat, m = b.highlight ? resolveMark(b.highlight) : null;
      arrive(beatText(b, m), () => {
        if (m) { setPhase('arriving'); later(() => drag(m), reducedMotion() ? 0 : 180); }
      });
    });
    document.fonts?.ready.then(() => { if (alive.current && run === bindingRun.current) onMove(); });
    return () => {
      alive.current = false; clearAll(); bindTarget(null); restoreRaised(); mo.disconnect(); ro.disconnect();
      document.querySelectorAll('[data-guide-hover]').forEach((n) => n.removeAttribute('data-guide-hover'));
      window.removeEventListener('scroll', onMove, true); window.removeEventListener('resize', onMove);
      window.visualViewport?.removeEventListener('resize', onMove);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.beatKey, p.detached, p.transitioning, p.pageKey, beat.target, beat.section, beat.fallback, beat.action]);

  useEffect(() => () => {
    markEl.current?.el.removeAttribute('data-guide-mark-target');
    const r = document.documentElement;
    r.classList.remove('wt-active', 'wt-reserving'); r.style.removeProperty('--wt-reserve'); r.style.removeProperty('--wt-sheet-h');
  }, []);

  useEffect(() => { if (phaseRef.current === 'settled' || phaseRef.current === 'detached') frame(() => update(true)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [p.paused]);
  useLayoutEffect(() => { update(false); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [shown.body, p.related?.length, p.paused]);
  useEffect(() => {
    if ((phase === 'settled' || phase === 'missing' || phase === 'detached') && !isField(document.activeElement)) titleRef.current?.focus({ preventScroll: true });
  }, [phase, p.beatKey]);

  const typeInto = (host: HTMLElement | null, text: string, then: () => void) => {
    const field = (host?.matches('input, textarea') ? host : host?.querySelector('input, textarea')) as HTMLInputElement | HTMLTextAreaElement | null;
    if (!field) { then(); return; }
    const reduce = reducedMotion();
    setPhase('acting');
    if (!reduce) { setPress(true); later(() => setPress(false), 180); }
    field.focus({ preventScroll: true });
    if (reduce) { setNativeValue(field, text); later(then, 400); return; }
    setNativeValue(field, '');
    let i = 0;
    const one = () => { i += 1; setNativeValue(field, text.slice(0, i)); if (i < text.length) later(one, 26); else later(then, 700); };
    later(one, 120);
  };

  const recover = () => { if (!cb.current.onRecoverClick()) missing(); };
  /** The forward link is not on the page. Never route silently: show a retry and keep the beat. */
  const navMissing = () => { setNavMiss(true); setPhase('missing'); };

  /**
   * Glide to a real control, hover, ripple and click it once. A nav press (`nav`) calls `then`
   * synchronously after the click so the route change and the next stop land in one render.
   */
  const pressReal = (sel: string, nav: boolean, then: () => void, menu?: string) => {
    const reduce = reducedMotion();
    const el = queryVisible(sel);
    if (!el && menu) {
      const m = queryVisible(menu);
      if (m) { setPhase('acting'); m.click(); later(() => pressReal(sel, nav, then), 350); return; }
    }
    if (!el || blocked(el)) { if (nav) navMissing(); else recover(); return; }
    setPhase('acting');
    el.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    waitStable(() => rectOf(el!), () => {
      glide(() => (el!.isConnected ? aimPoint(rectOf(el!), el) : null), () => {
        el!.setAttribute('data-guide-hover', 'true');
        later(() => {
          const aim = aimPoint(rectOf(el!), el);
          if (!reduce) { setPress(true); setRipple({ p: aim, k: Date.now() }); }
          later(() => {
            setPress(false); el!.removeAttribute('data-guide-hover');
            const cur = el!.isConnected ? el : queryVisible(sel);
            if (!cur || blocked(cur)) { if (nav) navMissing(); else recover(); return; }
            if (nav) { glideFromClick = true; cb.current.onViaClick?.(); cur.click(); done.current = true; then(); return; }
            if (cb.current.beat.pressNavigates) {
              // This real action opens its conversation itself. Do not race it with a second route change.
              cb.current.onViaClick?.(); done.current = true; glideFromClick = true;
              cur.click(); cb.current.onNext(); return;
            }
            cur.click();
            later(then, reduce ? 120 : 460);
          }, reduce ? 0 : 220);
        }, reduce ? 0 : HOVER_MS);
      });
    }, reduce, frame);
  };

  const finish = () => {
    const via = cb.current.exitVia;
    if (via && !cb.current.paused) { pressReal(via.target, true, () => cb.current.onNext(), via.menu); return; }
    done.current = true; cb.current.onNext();
  };

  /** A value beat's real action runs once; its result stays visible briefly, then the tour moves on. */
  const afterPress = () => {
    setOutcome(true); setPhase('acting');
    later(finish, reducedMotion() ? 300 : 1400);
  };

  const next = () => {
    if (boundKey !== cb.current.beatKey) return;
    if (done.current || p.transitioning || p.detached) return;
    if (!['settled', 'missing'].includes(phaseRef.current)) return;
    const b = cb.current.beat;
    if (navMiss) { setNavMiss(false); finish(); return; }
    if (phaseRef.current === 'missing' || cb.current.paused) { done.current = true; cb.current.onNext(); return; }
    if (!outcome && b.press) { pressReal(b.press, false, afterPress); return; }
    if (!outcome && b.action === 'type' && b.text) { typeInto(targetRef.current, b.text, finish); return; }
    finish();
  };
  const nextRef = useRef(next);
  nextRef.current = next;
  useEffect(() => { p.control.current = { next: () => nextRef.current() }; return () => { p.control.current = null; }; });

  useEffect(() => {
    if (!p.playing || p.paused || hovered || (phase !== 'settled' && phase !== 'missing')) return;
    const id = window.setTimeout(() => { if (alive.current) nextRef.current(); }, AUTOPLAY_MS);
    return () => clearTimeout(id);
  }, [p.playing, p.paused, hovered, phase, p.beatKey, shown.body]);

  if (typeof document === 'undefined') return null;
  const hover = (v: boolean) => { setHovered(v); cb.current.onHover?.(v); };
  const ringOn = !!section && !p.detached && !p.transitioning && phase !== 'missing';
  const pad = 8;
  const isMissing = phase === 'missing';
  const text: Shown = isMissing && navMiss ? { title: 'The next link is not showing', body: 'This link is not available yet. Try this step again, or explore the page yourself.' }
    : isMissing ? { title: 'This part is not showing yet', body: 'This part is not ready yet. You can explore the page or carry on with the tour.' }
    : p.detached ? { title: shown.title, body: 'You are exploring on your own. Resume when you want to pick up the tour here.' } : shown;
  const busy = boundKey !== p.beatKey || !['settled', 'missing'].includes(phase);

  return createPortal(
    <div className="wt-layer" data-guide-ui="" data-testid="guide-pointer-layer" data-binding-ready={boundKey === p.beatKey ? 'true' : 'false'} data-phase={phase} data-step-id={p.stepId} data-beat={p.beatIndex}
      data-beat-count={p.beatCount} data-beat-id={beat.id} data-action={beat.press ? 'press' : beat.action ?? 'point'} data-outcome={outcome ? 'true' : 'false'}
      data-highlight={marks ? 'true' : 'false'} data-nav={navMiss ? 'missing' : p.navMode ?? 'start'} data-mobile={mobile ? 'true' : 'false'} data-dock={dock} data-paused={p.paused ? 'true' : 'false'}>
      {ringOn && section && (
        <div className="wt-section" data-testid="guide-section-ring" aria-hidden
          style={{ transform: `translate3d(${section.left - pad}px, ${section.top - pad}px, 0)`, width: section.width + pad * 2, height: section.height + pad * 2 }} />
      )}
      {marks && marks.rects.map((r, i) => (
        <div key={i} aria-hidden data-testid="guide-mark" style={{ position: 'fixed', left: 0, top: 0, zIndex: 1, pointerEvents: 'none', transform: `translate3d(${r.left}px, ${r.top}px, 0)`, width: r.width, height: r.height }}>
          <span className="wt-mark-rect" data-on={marks.on ? 'true' : 'false'} data-fade={marks.fade ? 'true' : 'false'}
            style={{ position: 'absolute', inset: 0, transitionDuration: `${Math.round(r.dur)}ms, 260ms`, transitionDelay: `${Math.round(r.delay)}ms, 0ms` }} />
        </div>
      ))}
      {ripple && !mobile && <span key={ripple.k} className="wt-ripple" data-testid="guide-pointer-ripple" aria-hidden style={{ left: ripple.p.x, top: ripple.p.y }} />}
      {!mobile && (
        <div ref={cursorRef} className="wt-cursor" data-testid="guide-cursor" aria-hidden data-press={press ? 'true' : 'false'}
          data-state={p.paused || p.detached ? 'aside' : phase === 'travelling' || phase === 'acting' || phase === 'dragging' ? 'moving' : 'still'}
          style={{ width: CURSOR_W, height: CURSOR_H, opacity: !p.transitioning && ['travelling', 'arriving', 'settled', 'dragging', 'acting', 'detached'].includes(phase) ? undefined : 0 }}>
          <div className="wt-bob"><img src={cursorSrc} alt="" width={CURSOR_W} height={CURSOR_H} draggable={false} /></div>
        </div>
      )}
      <WalkthroughWidget ref={widgetRef} stepId={p.stepId} beatKey={p.beatKey} label={p.label} chapters={p.chapters} chapterIndex={p.chapterIndex}
        stepIndex={p.stepIndex} stepCount={p.stepCount} beatIndex={p.beatIndex} beatCount={p.beatCount}
        title={text.title} body={text.body} phrase={isMissing || p.detached ? undefined : text.phrase} fits={p.fits} related={p.related}
        dock={dock} box={box} paused={p.paused} detached={p.detached} playing={p.playing} hovered={hovered}
        canBack={!!p.onBack && !busy} canNext={!p.detached && !p.transitioning && !busy}
        meter={p.playing && !hovered && !p.paused && phase === 'settled'} autoplayMs={AUTOPLAY_MS} nextLabel={p.nextLabel ?? 'Next'} titleRef={titleRef}
        onHover={hover} onBack={() => cb.current.onBack?.()} onSkip={() => { clearAll(); cb.current.onSkip(); }} onResume={() => cb.current.onResume()}
        onPlay={() => cb.current.onPlayToggle()} onNext={next} />
    </div>,
    document.body,
  );
}
