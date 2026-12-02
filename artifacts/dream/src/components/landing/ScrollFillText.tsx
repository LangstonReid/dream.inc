import { useEffect, useMemo, useRef } from 'react';
import { landingEvent } from '@/lib/landing-analytics';
import { useReducedMotion } from '@/hooks/landing/motion';

// Owner-selected #cfcecb applies only to unrevealed statement words.
const FROM = [207, 206, 203];
const TO = [29, 17, 7];
const FILL_END = 0.85;
const STICKY_TOP = 72;

/** Statement scroll-fill (spec 6.2, 7.3). Colors are written to span refs in rAF, no React re-render per frame. */
export function ScrollFillText({ text, eyebrow, eyebrowId }: { text: string; eyebrow: string; eyebrowId: string }) {
  const reduced = useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const spans = useRef<(HTMLSpanElement | null)[]>([]);
  const words = useMemo(() => text.split(' '), [text]);
  const completed = useRef(false);

  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    const n = words.length;
    const update = () => {
      raf = 0;
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const travel = rect.height - (window.innerHeight - STICKY_TOP);
      const progress = travel <= 0 ? 1 : Math.min(1, Math.max(0, (STICKY_TOP - rect.top) / travel));
      const p = Math.min(1, progress / FILL_END);
      for (let i = 0; i < n; i++) {
        const f = Math.min(1, Math.max(0, p * n - i));
        const s = spans.current[i];
        if (s) s.style.color = `rgb(${FROM.map((v, k) => Math.round(v + (TO[k] - v) * f)).join(',')})`;
      }
      el.dataset.progress = p.toFixed(3);
      if (p >= 1 && !completed.current) { completed.current = true; landingEvent('statement_complete'); }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reduced, words]);

  if (reduced) {
    return (
      <section className="lp-statement lp-statement--static" aria-labelledby={eyebrowId} data-testid="section-statement" data-mode="static">
        <div className="lp-wrap">
          <h2 id={eyebrowId} className="lp-eyebrow">{eyebrow}</h2>
          <p className="lp-statement__text" data-testid="text-statement">{text}</p>
        </div>
      </section>
    );
  }

  return (
    <section ref={sectionRef} className="lp-statement lp-statement--fill" aria-labelledby={eyebrowId} data-testid="section-statement" data-mode="fill">
      <div className="lp-statement__sticky">
        <h2 id={eyebrowId} className="lp-eyebrow">{eyebrow}</h2>
        <p className="lp-statement__text" data-testid="text-statement">
          <span className="sr-only">{text}</span>
          {words.map((w, i) => (
            <span key={i} aria-hidden="true" ref={(el) => { spans.current[i] = el; }} style={{ color: `rgb(${FROM.join(',')})` }}>
              {w}{i < words.length - 1 ? ' ' : ''}
            </span>
          ))}
        </p>
      </div>
    </section>
  );
}
