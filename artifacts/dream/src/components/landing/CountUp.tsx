import { useEffect, useState } from 'react';
import { useReducedMotion } from '@/hooks/landing/motion';

/** Counts 0 to `to` once `start` is true. Reduced motion shows the final value. */
export function CountUp({ to, start, delay = 0, duration = 900, testId }: { to: number; start: boolean; delay?: number; duration?: number; testId?: string }) {
  const reduced = useReducedMotion();
  const [v, setV] = useState(reduced ? to : 0);
  useEffect(() => {
    if (reduced) { setV(to); return; }
    if (!start) return;
    let raf = 0;
    const t0 = performance.now() + delay;
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / duration));
      setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [start, reduced, to, delay, duration]);
  return (
    <>
      <span aria-hidden="true" className="lp-tnum" data-testid={testId}>{v}</span>
      <span className="sr-only">{to}</span>
    </>
  );
}
