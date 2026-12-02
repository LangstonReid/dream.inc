import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { landingEvent } from '@/lib/landing-analytics';
import { HOW, HOW_RAIL, STEPS, type Step } from '@/content/landing';
import { useInView, useMediaQuery, usePageVisible, useReducedMotion } from '@/hooks/landing/motion';
import { stepProgress } from '@/hooks/landing/step-progress';
// Below the fold: step visuals and their timelines load as a separate chunk.
const LazyStepVisual = lazy(() => import('@/visuals/landing/StepVisual'));

function StepVisual({ id, playing }: { id: string; playing: boolean }) {
  return (
    <Suspense fallback={<div className="lp-tray lp-vis-skeleton" aria-hidden="true" />}>
      <LazyStepVisual id={id} playing={playing} />
    </Suspense>
  );
}

const ease = [0.22, 1, 0.36, 1] as const;

/** Mobile and tablet: the visual plays when 50% in view and replays on re-entry. */
function InlineVisual({ step, tabVisible }: { step: Step; tabVisible: boolean }) {
  const [ref, inView] = useInView<HTMLDivElement>({ threshold: 0.5 });
  return (
    <div ref={ref} className="lp-how__inline" data-playing={inView}>
      <StepVisual id={step.id} playing={inView && tabVisible} />
    </div>
  );
}

export function HowItWorks() {
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const reduced = useReducedMotion();
  const tabVisible = usePageVisible();
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  const activeRef = useRef(0);
  const playingRef = useRef(false);
  const refs = useRef<(HTMLLIElement | null)[]>([]);
  const listRef = useRef<HTMLOListElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const tracked = useRef(-1);

  // The screen, active dot and continuous fill share one RAF and one set of
  // measurements. Fast/reverse scroll and reflow cannot leave them disagreeing.
  useEffect(() => {
    let raf = 0;
    let alive = true;
    const update = () => {
      raf = 0;
      const bounds = refs.current.map(el => el?.getBoundingClientRect());
      if (bounds.length !== STEPS.length || bounds.some(box => !box)) return;
      const { active: next, progress } = stepProgress(
        bounds.map(box => (box!.top + box!.bottom) / 2), window.innerHeight / 2,
      );
      const stage = stageRef.current?.getBoundingClientRect();
      const visibleHeight = stage ? Math.min(stage.bottom, window.innerHeight) - Math.max(stage.top, 72) : 0;
      const inView = !!stage && visibleHeight >= Math.min(stage.height * 0.35, 140);
      if (inView !== playingRef.current) {
        playingRef.current = inView;
        setPlaying(inView);
      }
      if (fillRef.current) fillRef.current.style.transform = `scaleY(${progress})`;
      if (sectionRef.current) sectionRef.current.dataset.progress = progress.toFixed(5);
      if (next !== activeRef.current) {
        activeRef.current = next;
        setActive(next);
      }
      if (bounds[0]!.top < window.innerHeight && bounds.at(-1)!.bottom > 0 && tracked.current !== next) {
        tracked.current = next;
        landingEvent('howitworks_step_view', { step: next + 1 });
      }
    };
    const on = () => { if (alive && !raf) raf = requestAnimationFrame(update); };
    const resize = new ResizeObserver(on);
    if (listRef.current) resize.observe(listRef.current);
    refs.current.forEach(el => { if (el) resize.observe(el); });
    on();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    document.fonts?.ready.then(on);
    return () => {
      alive = false;
      resize.disconnect();
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [isDesktop]);

  const goTo = (i: number) => {
    landingEvent('howitworks_dot_click', { step: i + 1 });
    refs.current[i]?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
  };

  const current = STEPS[active];

  return (
    <section ref={sectionRef} id="how" className="lp-section lp-how" aria-labelledby="how-title" data-testid="section-how" data-layout={isDesktop ? 'sticky' : 'stacked'}>
      <div className="lp-wrap">
        <p className="lp-eyebrow">{HOW.eyebrow}</p>
        <h2 id="how-title" className="lp-h2 lp-how__h2">
          {HOW.h2Line1}<br /><strong>{HOW.h2Line2}</strong>
        </h2>

        {!isDesktop && (
          <div className="lp-how__mbar" aria-hidden="true" data-testid="bar-how-progress">
            {STEPS.map((s, i) => <span key={s.id} data-on={i <= active} />)}
          </div>
        )}

        <div className="lp-how__grid">
          {isDesktop && (
            <nav className="lp-how__rail" aria-label={HOW_RAIL.label} data-testid="nav-how-rail">
              <span className="lp-how__railtrack" aria-hidden="true"><span ref={fillRef} className="lp-how__railfill" /></span>
              {STEPS.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  className="lp-how__dot"
                  data-done={i < active}
                  aria-label={HOW_RAIL.stepLabel(i + 1, s.title)}
                  aria-current={i === active ? 'step' : undefined}
                  onClick={() => goTo(i)}
                  data-testid={`button-how-dot-${i + 1}`}
                />
              ))}
            </nav>
          )}

          <ol ref={listRef} className="lp-how__steps">
            {STEPS.map((step, i) => (
              <li
                key={step.id}
                ref={(el) => { refs.current[i] = el; }}
                data-index={i}
                className="lp-how__step"
                data-active={i === active}
                data-testid={`step-${step.n}`}
              >
                <div className="lp-step__meta">
                  <span className="lp-step__n">{step.n}</span>
                  <span className={`lp-actor lp-actor--${step.actor}`}>{step.actor}</span>
                  {step.time && <span className="lp-time">{step.time}</span>}
                </div>
                <h3 className="lp-h3">{step.title}</h3>
                <div className="lp-step__body">{step.body.map((b) => <p key={b} className="lp-body">{b}</p>)}</div>
                {!isDesktop && <InlineVisual step={step} tabVisible={tabVisible} />}
              </li>
            ))}
          </ol>

          {isDesktop && (
            <div ref={stageRef} className="lp-how__stage" data-testid="stage-how" data-active-step={active + 1}>
                <motion.div
                  key={current.id}
                  className="lp-how__stageinner"
                  initial={reduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: reduced ? 0 : 0.18, ease } }}
                >
                  <StepVisual id={current.id} playing={playing && tabVisible} />
                </motion.div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
