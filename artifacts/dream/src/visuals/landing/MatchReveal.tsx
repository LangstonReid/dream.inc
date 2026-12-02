import { MATCH_VISUAL as V } from '@/content/landing';
import { Av, FINAL, SparkIcon, VisualTray } from './parts';

/** Step 03, the reveal. Phases: 1 line draws, 2 Dan resolves, 3 signal chips, 4 why this fits. */
export const MATCH_OFFSETS = [200, 600, 1100, 1500];

function Half({ p, resolved = true }: { p: typeof V.a | typeof V.b; resolved?: boolean }) {
  return (
    <div className="lp-mr__half" data-resolved={resolved}>
      <div className="lp-mr__who">
        <Av initials={p.initials} tone={p.tone} size={36} />
        <div><strong>{p.name}</strong><span>{p.role}</span></div>
      </div>
      <p className="lp-mr__label">{p.label}</p>
      <p className="lp-mr__quote">{p.quote}</p>
      <span className="lp-mr__ghost"><i /><i /><i /><i /></span>
    </div>
  );
}

export function MatchReveal({ phase = FINAL }: { phase?: number }) {
  return (
    <VisualTray id="step-03" sr={V.sr} sample={false} className="lp-vis--match">
      <div className="lp-mr">
        <div className="lp-mr__head"><span>{V.head}</span><span className="lp-fit lp-fit--good" data-show={phase >= 2}>{V.fit}</span></div>
        <div className="lp-mr__cols">
          <Half p={V.a} />
          <Half p={V.b} resolved={phase >= 2} />
          <span className="lp-mr__line" data-on={phase >= 1} />
        </div>
        <div className="lp-mr__chips">
          {V.signals.map((s, i) => (
            <span key={s} data-on={phase >= 3} style={{ transitionDelay: phase >= 3 ? `${i * 60}ms` : '0ms' }}>{s}</span>
          ))}
        </div>
        <p className="lp-mr__why" data-on={phase >= 4}>
          <span className="lp-mr__spark"><SparkIcon /></span>
          <span><strong>{V.whyLabel}</strong> {V.why}</span>
        </p>
      </div>
    </VisualTray>
  );
}
