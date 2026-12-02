import { useEffect, useRef, useState } from 'react';
import { BadgeDollarSign, LineChart, Repeat, Users, type LucideIcon } from 'lucide-react';
import { VALUE } from '@/content/landing';
import { useReducedMotion } from '@/hooks/landing/motion';
import '@/styles/landing-value.css';

const ICONS: Record<(typeof VALUE.cards)[number]['icon'], LucideIcon> = { Users, LineChart, Repeat, BadgeDollarSign };

/** Accurate 30% trigger: latches once intersectionRatio >= .3 (or the section is fully visible if taller than viewport-capped). */
function useEnterOnce<T extends Element>(ratio: number) {
  const ref = useRef<T>(null);
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || entered) return;
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        // Tall sections can never reach 30% of their own area on short viewports; also accept 30% of the viewport covered.
        const vh = e.rootBounds?.height ?? window.innerHeight;
        if (e.isIntersecting && (e.intersectionRatio >= ratio || e.intersectionRect.height >= vh * ratio)) {
          setEntered(true);
          io.disconnect();
        }
      }
    }, { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, [ratio, entered]);
  return [ref, entered] as const;
}

export function ValueSection() {
  const reduced = useReducedMotion();
  const [ref, entered] = useEnterOnce<HTMLElement>(0.3);
  const state = reduced ? 'static' : entered ? 'in' : 'pre';

  // Normalize every stroked SVG primitive so the dash draw covers path/circle/line/rect/polyline alike.
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    root.querySelectorAll<SVGGeometryElement>('.lp-value__icon svg > *').forEach(n => n.setAttribute('pathLength', '1'));
  }, [ref]);

  return (
    <section id="value" aria-labelledby="value-title" ref={ref} className="lp-value" data-state={state} data-testid="section-value">
      <div className="lp-value__inner">
        <header className="lp-value__head">
          <p className="lp-value__eyebrow">{VALUE.eyebrow}</p>
          <h2 id="value-title" className="lp-value__title">{VALUE.headline}</h2>
        </header>
        <ul className="lp-value__grid">
          {VALUE.cards.map((c, i) => {
            const Icon = ICONS[c.icon];
            return (
              <li key={c.number} className="lp-value__item" style={{ ['--i' as string]: i }} data-testid={`card-value-${c.number}`}>
                <div className="lp-value__card">
                  <span className="lp-value__num" aria-hidden="true">{c.number}</span>
                  <span className="lp-value__icon" aria-hidden="true">
                    <Icon size={20} strokeWidth={1.75} absoluteStrokeWidth={false} aria-hidden="true" focusable="false" />
                  </span>
                  <h3 className="lp-value__card-title">{c.title}</h3>
                  <p className="lp-value__line">{c.line}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
