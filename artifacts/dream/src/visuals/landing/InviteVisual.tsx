import { INVITE_VISUAL as V } from '@/content/landing';
import { Av, BrowserFrame, CheckIcon, CursorDot, FINAL, VisualTray } from './parts';

/**
 * Step 01. Phases: 1 swatch navy, 2 cursor travels, 3 swatch burgundy,
 * 4 swatch settles green + tap + Copied + tooltip, 5 tooltip and cursor gone.
 */
export const INVITE_OFFSETS = [300, 600, 800, 1300, 2300];

export function InviteVisual({ phase = FINAL }: { phase?: number }) {
  const swatch = phase === 1 || phase === 2 ? V.swatches.navy : phase === 3 ? V.swatches.burgundy : V.swatches.green;
  const copied = phase >= 4;
  return (
    <VisualTray id="step-01" sr={V.sr} className="lp-vis--invite">
      <BrowserFrame url={V.url}>
        <div className="lp-inv__head" style={{ background: swatch }}>
          <span className="lp-inv__logo">{V.initial}</span>
          <p className="lp-inv__name">{V.name}</p>
          <p className="lp-inv__host">{V.host}</p>
        </div>
        <div className="lp-inv__body">
          <div className="lp-inv__members">
            <span className="lp-avs">{V.avatars.map((t, i) => <Av key={t} tone={t} initials={['MA', 'DK', 'PS', 'LG'][i]} size={28} />)}</span>
            <span><strong>{V.membersIn}</strong> {V.membersSuffix}</span>
          </div>
          <span className="lp-inv__join">{V.join}</span>
        </div>
      </BrowserFrame>
      <div className="lp-inv__pop lp-float">
        <p className="lp-inv__poptitle">{V.popoverTitle}</p>
        <div className="lp-inv__field">
          <span className="lp-inv__url">{V.link}</span>
          <span className="lp-inv__copy" data-copied={copied}>
            {copied ? <><CheckIcon /> {V.copied}</> : V.copy}
            <CursorDot x={phase >= 2 ? 6 : 90} y={phase >= 2 ? 4 : 50} visible={phase >= 2 && phase < 5} tap={phase === 4} />
          </span>
          <span className="lp-inv__tip" data-show={phase === 4}>{V.copied}</span>
        </div>
      </div>
    </VisualTray>
  );
}
