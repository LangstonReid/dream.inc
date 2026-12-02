import { useEffect, useRef, useState } from 'react';
import { REPORT_VISUAL as V } from '@/content/landing';
import { FINAL, VisualTray } from './parts';

/** Step 05. Phases: 1 KPIs count, 2 line draws, 3 bars grow, 4 tab nudges to Deep dive, 5 back. */
export const REPORT_OFFSETS = [100, 300, 700, 1800, 2600];

function Kpi({ value, decimals, suffix, run }: { value: number; decimals: number; suffix: string; run: boolean }) {
  const [v, setV] = useState(run ? 0 : value);
  const raf = useRef(0);
  useEffect(() => {
    if (!run) { setV(value); return; }
    const start = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 900);
      setV(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [run, value]);
  return <>{v.toFixed(decimals)}{suffix}</>;
}

export function ReportVisual({ phase = FINAL, animate = false }: { phase?: number; animate?: boolean }) {
  const max = Math.max(...V.weekly);
  const w = 260; const h = 96;
  const pts = V.weekly.map((y, i) => `${(i / (V.weekly.length - 1)) * w},${h - (y / max) * (h - 8) - 4}`).join(' ');
  const barMax = Math.max(...V.bars.map((b) => b.value));
  const tab = phase === 4 ? 1 : 0;
  const started = phase >= 1;
  return (
    <VisualTray id="step-05" sr={V.sr} className="lp-vis--report">
      <div className="lp-rp">
        <div className="lp-rp__head">
          <div><strong>{V.title}</strong><span>{V.subtitle}</span></div>
          <span className="lp-pill-static">{V.export}</span>
        </div>
        <div className="lp-rp__tabs">
          {V.tabs.map((t, i) => <span key={t} data-active={i === tab}>{t}</span>)}
          <span className="lp-rp__ind" style={{ transform: `translateX(${tab * 100}%)` }} />
        </div>
        <div className="lp-rp__kpis">
          {V.kpis.map((k) => (
            <div key={k.id} className="lp-rp__kpi" data-accent={k.accent}>
              <strong><Kpi value={k.value} decimals={k.decimals} suffix={k.suffix} run={animate && started} /></strong>
              <span>{k.label}</span>
            </div>
          ))}
        </div>
        <div className="lp-rp__panels">
          <div className="lp-rp__panel">
            <p className="lp-rp__ptitle">{V.lineTitle}</p>
            <svg viewBox={`0 0 ${w} ${h}`} className="lp-rp__line" preserveAspectRatio="none">
              <polyline points={pts} pathLength={1} data-on={phase >= 2} />
            </svg>
          </div>
          <div className="lp-rp__panel">
            <p className="lp-rp__ptitle">{V.barsTitle}</p>
            <ul className="lp-rp__bars">
              {V.bars.map((b, i) => (
                <li key={b.label}>
                  <span>{b.label}</span>
                  <span className="lp-rp__track">
                    <span style={{ transform: `scaleX(${phase >= 3 ? b.value / barMax : 0})`, transitionDelay: `${i * 80}ms` }} />
                  </span>
                  <span className="lp-rp__bv">{b.value}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="lp-rp__outcomes">{V.outcomes.map((o) => <span key={o}>{o}</span>)}</div>
      </div>
    </VisualTray>
  );
}
