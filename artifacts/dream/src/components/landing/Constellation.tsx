import { useEffect, useRef } from 'react';
import { CONSTELLATION as C } from '@/content/landing';
import { useMediaQuery, useReducedMotion } from '@/hooks/landing/motion';

const COLORS = ['#B8835C', '#6F8F80', '#8C6FD1', '#C9A27E'];

/**
 * Final CTA constellation (spec 6.10). One canvas, capped at 30fps, paused out of view and on hidden tabs.
 * Touch devices and reduced motion: static dots, no lines, no loop.
 */
export default function Constellation() {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const fine = useMediaQuery('(hover: hover) and (pointer: fine)');
  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const animated = !reduced && fine;
    canvas.dataset.mode = animated ? 'live' : 'static';
    canvas.dataset.running = 'false';

    // Deterministic seeded layout so the field is stable between visits.
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const dots = Array.from({ length: C.dots }, () => ({
      x: rnd(), y: rnd(), r: 1.6 + rnd() * 1.8, c: COLORS[Math.floor(rnd() * COLORS.length)],
      period: (C.minPeriod + rnd() * (C.maxPeriod - C.minPeriod)) * 1000, phase: rnd() * Math.PI * 2,
    }));

    let w = 0; let h = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = host.clientWidth; h = host.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const pos = (d: typeof dots[number], t: number) => {
      const a = d.phase + (t / d.period) * Math.PI * 2;
      return { x: d.x * w + Math.cos(a) * C.radius, y: d.y * h + Math.sin(a * 0.8) * C.radius };
    };

    let pointer: { x: number; y: number } | null = null;
    let lineAlpha = 0; let pair = '';
    const draw = (t: number, dt: number) => {
      ctx.clearRect(0, 0, w, h);
      const pts = dots.map((d) => pos(d, animated ? t : 0));
      ctx.globalAlpha = 0.25;
      pts.forEach((p, i) => { ctx.beginPath(); ctx.arc(p.x, p.y, dots[i].r, 0, Math.PI * 2); ctx.fillStyle = dots[i].c; ctx.fill(); });
      ctx.globalAlpha = 1;
      if (!animated) return;
      if (pointer) {
        const near = pts.map((p, i) => ({ i, d: (p.x - pointer!.x) ** 2 + (p.y - pointer!.y) ** 2 })).sort((a, b) => a.d - b.d).slice(0, 2);
        const key = `${near[0].i}-${near[1].i}`;
        if (key !== pair) { pair = key; lineAlpha = 0; }
        lineAlpha = Math.min(1, lineAlpha + dt / 200);
        const a = pts[near[0].i]; const b = pts[near[1].i];
        ctx.strokeStyle = `rgba(140, 111, 209, ${0.75 * lineAlpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        [a, b].forEach((p) => { ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fillStyle = `rgba(140, 111, 209, ${0.8 * lineAlpha})`; ctx.fill(); });
      } else { lineAlpha = 0; pair = ''; }
    };

    resize();
    draw(0, 0);
    const ro = new ResizeObserver(() => { resize(); draw(performance.now(), 0); });
    ro.observe(host);
    if (!animated) return () => ro.disconnect();

    let raf = 0; let last = 0; let inView = false;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < 1000 / C.fps) return;
      const dt = last ? t - last : 0; last = t;
      draw(t, dt);
    };
    const start = () => { if (!raf && inView && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); canvas.dataset.running = 'true'; } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; canvas.dataset.running = 'false'; };
    const io = new IntersectionObserver(([e]) => { inView = e.isIntersecting; if (inView) start(); else stop(); });
    io.observe(host);
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener('visibilitychange', onVis);
    const section = host.closest('section') ?? host;
    const onMove = (e: PointerEvent) => { const r = host.getBoundingClientRect(); pointer = { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const onLeave = () => { pointer = null; };
    section.addEventListener('pointermove', onMove as EventListener);
    section.addEventListener('pointerleave', onLeave);
    return () => {
      stop(); io.disconnect(); ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      section.removeEventListener('pointermove', onMove as EventListener);
      section.removeEventListener('pointerleave', onLeave);
    };
  }, [reduced, fine]);
  return <canvas ref={ref} className="lp-constellation" aria-hidden="true" data-testid="canvas-constellation" />;
}
