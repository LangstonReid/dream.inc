import { useState } from 'react';
import { useInView, useLoopPhase, usePageVisible, useReducedMotion } from '@/hooks/landing/motion';
import { HERO_LOOP_MS, HERO_OFFSETS, HeroDemo } from './HeroDemo';

/** Hero demo loop: pauses on hover, out of view, or hidden tab. Reduced motion: static with toast. */
export function HeroLoop() {
  const reduced = useReducedMotion();
  const [ref, inView] = useInView<HTMLDivElement>({ threshold: 0.2 });
  const [hovered, setHovered] = useState(false);
  const pageVisible = usePageVisible();
  const running = !reduced && inView && !hovered && pageVisible;
  const phase = useLoopPhase(HERO_OFFSETS, HERO_LOOP_MS, running);
  return (
    <div
      ref={ref}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      data-testid="hero-loop"
      data-running={running}
      data-phase={reduced ? 'static' : phase}
    >
      <HeroDemo phase={reduced ? 0 : phase} still={reduced} />
    </div>
  );
}
