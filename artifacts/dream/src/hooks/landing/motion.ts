import { useEffect, useRef, useState, type RefObject } from 'react';

const RM = '(prefers-reduced-motion: reduce)';

export function useMediaQuery(query: string) {
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    setMatch(mq.matches);
    const on = (e: MediaQueryListEvent) => setMatch(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}

export const useReducedMotion = () => useMediaQuery(RM);
export const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia(RM).matches;

/** IntersectionObserver visibility. `once` latches true after first entry. */
export function useInView<T extends Element>(opts: { threshold?: number; rootMargin?: string; once?: boolean } = {}): [RefObject<T | null>, boolean] {
  const { threshold = 0.4, rootMargin = '0px', once = false } = opts;
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setInView(true); if (once) io.disconnect(); }
      else if (!once) setInView(false);
    }, { threshold, rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold, rootMargin, once]);
  return [ref, inView];
}

export function usePageVisible() {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden);
  useEffect(() => {
    const on = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return visible;
}

/**
 * One-shot timeline: returns the phase index. When `playing` turns true it restarts at 0
 * and advances at each offset. Reduced motion jumps to the final phase. Fully cancellable.
 */
export function useTimeline(offsets: readonly number[], playing: boolean) {
  const reduced = useReducedMotion();
  const final = offsets.length;
  const [phase, setPhase] = useState(reduced ? final : 0);
  const key = offsets.join(',');
  useEffect(() => {
    if (reduced) { setPhase(final); return; }
    if (!playing) return;
    setPhase(0);
    const timers = offsets.map((ms, i) => window.setTimeout(() => setPhase(i + 1), ms));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, reduced, key, final]);
  return phase;
}

/**
 * Pausable looping clock. Elapsed time only advances while `running`, so pausing
 * mid-loop resumes from the same moment. Returns the phase index within the loop.
 */
export function useLoopPhase(offsets: readonly number[], loopMs: number, running: boolean) {
  const [phase, setPhase] = useState(0);
  const elapsed = useRef(0);
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      elapsed.current = (elapsed.current + (now - last)) % loopMs;
      last = now;
      const t = elapsed.current;
      let p = 0;
      while (p < offsets.length && t >= offsets[p]) p++;
      setPhase((prev) => (prev === p ? prev : p));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, loopMs, offsets]);
  return phase;
}
