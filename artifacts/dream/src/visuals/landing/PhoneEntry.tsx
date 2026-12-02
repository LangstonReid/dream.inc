import { ONBOARDING_VISUAL as V } from '@/content/landing';
import { CheckIcon, VisualTray } from './parts';

/** Step 02. `typed` is the number of characters of the answer shown; `done` flips the résumé row. */
export function PhoneEntry({ typed = V.answer.length, done = true, caret = false }: { typed?: number; done?: boolean; caret?: boolean }) {
  const text = V.answer.slice(0, typed);
  const chipOn = text.includes(V.chipTrigger);
  return (
    <VisualTray id="step-02" sr={V.sr} className="lp-vis--phone">
      <div className="lp-phone">
        <div className="lp-phone__screen">
          <div className="lp-phone__org"><span className="lp-phone__logo">{V.initial}</span>{V.org}</div>
          <div className="lp-phone__progress">
            {Array.from({ length: V.segments }, (_, i) => <span key={i} data-on={i < V.filled} />)}
          </div>
          <p className="lp-phone__label">{V.label}</p>
          <p className="lp-phone__prompt">{V.prompt}</p>
          <div className="lp-phone__field">
            {text}<span className="lp-caret" data-on={caret} />
          </div>
          <div className="lp-phone__chips">
            {V.chips.map((c) => <span key={c} data-on={c === V.selectedChip && chipOn}>{c}</span>)}
          </div>
          <div className="lp-phone__bg" data-done={done}>
            <span className="lp-phone__doc" />
            <span className="lp-phone__bgtext">
              <strong>{done ? V.background.done : V.background.idle}</strong>
              {done && <span>{V.background.file}</span>}
            </span>
            {done && <span className="lp-phone__ok"><CheckIcon size={11} /></span>}
          </div>
          <span className="lp-phone__next">{V.next}</span>
        </div>
      </div>
    </VisualTray>
  );
}
