import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { landingEvent } from '@/lib/landing-analytics';
import { CAROUSEL, ORGANIZER, QUOTE_SLIDES } from '@/content/landing';
import { useInView, usePageVisible, useReducedMotion } from '@/hooks/landing/motion';

const INTERVAL = 8000;

function Av({ initials, tone }: { initials: string; tone: string }) {
  return <span className="lp-av" style={{ background: `var(--av-${tone})`, color: 'var(--ink)' }}>{initials}</span>;
}

/**
 * Example quote carousel (spec 6.6). Every slide stays in the DOM; inactive slides are inert.
 * Auto-advance pauses on hover, focus, out of view, hidden tab and reduced motion.
 */
export function QuoteCarousel() {
  const n = QUOTE_SLIDES.length;
  const reduced = useReducedMotion();
  const [ref, inView] = useInView<HTMLDivElement>({ threshold: 0.3 });
  const pageVisible = usePageVisible();
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [announce, setAnnounce] = useState(false);
  const barRef = useRef<HTMLSpanElement>(null);
  const elapsed = useRef(0);
  const running = !reduced && inView && pageVisible && !hovered && !focused && n > 1;

  useEffect(() => {
    if (!running) return;
    let raf = 0; let last = performance.now();
    const tick = (now: number) => {
      elapsed.current += now - last; last = now;
      if (barRef.current) barRef.current.style.transform = `scaleX(${Math.min(1, elapsed.current / INTERVAL)})`;
      if (elapsed.current >= INTERVAL) {
        elapsed.current = 0;
        setAnnounce(false);
        setIndex((i) => (i + 1) % n);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, n]);

  const go = (dir: 'previous' | 'next') => {
    const next = (index + (dir === 'next' ? 1 : -1) + n) % n;
    elapsed.current = 0;
    if (barRef.current) barRef.current.style.transform = 'scaleX(0)';
    setAnnounce(true);
    setIndex(next);
    landingEvent('quote_nav', { direction: dir, index: next + 1 });
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); go('previous'); }
    if (e.key === 'ArrowRight') { e.preventDefault(); go('next'); }
  };

  return (
    <div
      ref={ref}
      className="lp-car"
      role="region"
      aria-roledescription="carousel"
      aria-label={CAROUSEL.label}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setFocused(false); }}
      onKeyDown={onKey}
      data-testid="carousel-quotes"
      data-index={index}
      data-running={running}
    >
      <div className="lp-car__slides" aria-live={announce ? 'polite' : 'off'}>
        {QUOTE_SLIDES.map((s, i) => {
          const on = i === index;
          return (
            <div
              key={s.id}
              className="lp-car__slide lp-quote-grid"
              role="group"
              aria-roledescription="slide"
              aria-label={CAROUSEL.slideLabel(i + 1, n)}
              aria-hidden={!on}
              data-active={on}
              inert={!on}
              data-testid={`slide-quote-${i + 1}`}
            >
              <figure className="lp-quote">
                <blockquote data-testid={`text-quote-${i + 1}`}>“{s.quote}”</blockquote>
                <figcaption>
                  <span className="lp-av" style={{ background: 'var(--logo-navy)', color: '#FFFFFF', width: 44, height: 44, fontSize: 16 }} aria-hidden="true">{s.person.initials}</span>
                  <div><strong>{s.person.name}</strong><span>{s.person.role}</span></div>
                </figcaption>
              </figure>
              <article className="lp-introcard" data-testid={i === 0 ? 'card-one-introduction' : `card-introduction-${i + 1}`}>
                <p className="lp-eyebrow">{s.intro.eyebrow}</p>
                <span className="lp-avs" style={{ marginTop: 16 }} aria-hidden="true">{s.intro.avatars.map((a) => <Av key={a.initials} {...a} />)}</span>
                <h3>{s.intro.title}</h3>
                <p>{s.intro.body}</p>
                <span className="lp-chip-good">{s.intro.chip}</span>
              </article>
            </div>
          );
        })}
      </div>
      <div className="lp-car__controls">
        <div className="lp-car__progress" aria-hidden="true"><span ref={barRef} /></div>
        <span className="lp-car__count" aria-hidden="true">{CAROUSEL.slideLabel(index + 1, n)}</span>
        <button type="button" className="lp-car__btn" aria-label={CAROUSEL.prev} onClick={() => go('previous')} data-testid="button-quote-prev"><ChevronLeft size={18} aria-hidden="true" /></button>
        <button type="button" className="lp-car__btn" aria-label={CAROUSEL.next} onClick={() => go('next')} data-testid="button-quote-next"><ChevronRight size={18} aria-hidden="true" /></button>
      </div>
      <p className="lp-example-note">{ORGANIZER.exampleNote}</p>
    </div>
  );
}
