import { useEffect, useRef } from 'react';
import { Plus } from 'lucide-react';
import { landingEvent } from '@/lib/landing-analytics';
import { FAQ } from '@/content/landing';
import { NAV_OFFSET } from '@/hooks/landing/scroll';
import { prefersReducedMotion } from '@/hooks/landing/motion';

/** Native details accordion: one open at a time, first open by default, deep-linkable by hash. */
export function Faq() {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const openFromHash = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id || !FAQ.items.some((f) => f.id === id)) return;
      const list = listRef.current;
      if (!list) return;
      list.querySelectorAll('details').forEach((d) => { d.open = d.id === id; });
      const el = document.getElementById(id);
      if (el) {
        const top = el.getBoundingClientRect().top + window.scrollY - NAV_OFFSET;
        window.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        el.querySelector('summary')?.focus({ preventScroll: true });
      }
    };
    // Wait a frame so layout above (sticky sections) is settled before scrolling.
    const raf = requestAnimationFrame(openFromHash);
    window.addEventListener('hashchange', openFromHash);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('hashchange', openFromHash); };
  }, []);

  const onToggle = (e: React.SyntheticEvent<HTMLDetailsElement>) => {
    const d = e.currentTarget;
    if (!d.open) return;
    // Enforce one-open even where the details name attribute is unsupported.
    listRef.current?.querySelectorAll('details').forEach((o) => { if (o !== d) o.open = false; });
    landingEvent('faq_open', { id: d.id });
  };

  return (
    <section className="lp-section" aria-labelledby="faq-title" data-testid="section-faq">
      <div className="lp-wrap lp-faq__grid">
        <div>
          <p className="lp-eyebrow">{FAQ.eyebrow}</p>
          <h2 id="faq-title" className="lp-h2">{FAQ.h2}</h2>
        </div>
        <div className="lp-faq__list" ref={listRef}>
          {FAQ.items.map((f, i) => (
            <details key={f.id} id={f.id} className="lp-faq__item" open={i === 0} onToggle={onToggle} {...{ name: 'landing-faq' }} data-testid={f.id}>
              <summary data-testid={`button-${f.id}`}>
                {f.q}
                <Plus size={20} className="lp-faq__icon" aria-hidden="true" />
              </summary>
              <div className="lp-faq__panel"><p>{f.a}</p></div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
