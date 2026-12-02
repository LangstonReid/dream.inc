import { APPROVE_VISUAL as V } from '@/content/landing';
import { Av, CheckIcon, FINAL, VisualTray } from './parts';

/**
 * Step 04. Phases: 1-3 rows tick, 4 decline strike, 5 approve pill pulses,
 * 6 chat slides in, 7 typing, 8 Maya bubble, 9 typing, 10 Dan bubble.
 */
export const APPROVE_OFFSETS = [300, 450, 600, 900, 1300, 1700, 1900, 2500, 2800, 3400];

export function ApproveQueue({ phase = FINAL }: { phase?: number }) {
  const selected = Math.min(3, phase);
  return (
    <VisualTray id="step-04" sr={V.sr} className="lp-vis--approve">
      <div className="lp-aq">
        <div className="lp-aq__bar">
          <span className="lp-aq__count">{selected} {V.selectedSuffix}</span>
          <span className="lp-aq__pill" data-pulse={phase === 5}>{V.approveLabel(Math.max(selected, 1))}</span>
        </div>
        <ul className="lp-aq__rows">
          {V.rows.map((r, i) => {
            const checked = !r.decline && phase >= i + 1;
            const declined = r.decline && phase >= 4;
            return (
              <li key={r.id} data-declined={declined}>
                <span className="lp-aq__box" data-on={checked}>{checked && <CheckIcon size={11} />}</span>
                <span className="lp-aq__name"><span className="lp-aq__strike">{r.names} · {r.topic}</span></span>
                {declined
                  ? <span className="lp-aq__declined">{V.declined}</span>
                  : <span className={`lp-fit lp-fit--${r.tone}`}>{r.fit}</span>}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="lp-aq__chat lp-float" data-on={phase >= 6}>
        <div className="lp-aq__chathead">
          <span className="lp-avs">{V.chat.avatars.map((a) => <Av key={a.initials} {...a} size={26} />)}</span>
          <div><strong>{V.chat.title}</strong><span>{V.chat.sub}</span></div>
        </div>
        <div className="lp-aq__msgs">
          {phase === 7 && <span className="lp-typing"><i /><i /><i /></span>}
          {phase >= 8 && <p className="lp-bubble">{V.chat.maya}</p>}
          {phase === 9 && <span className="lp-typing lp-typing--me"><i /><i /><i /></span>}
          {phase >= 10 && <p className="lp-bubble lp-bubble--me">{V.chat.dan}</p>}
        </div>
      </div>
    </VisualTray>
  );
}
