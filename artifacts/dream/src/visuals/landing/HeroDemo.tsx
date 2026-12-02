import { AnimatePresence, motion } from 'framer-motion';
import { HERO, HERO_LOOP as L, HERO_VISUAL as V } from '@/content/landing';
import { Av, BrowserFrame, CheckIcon, CursorDot, VisualTray } from './parts';

/**
 * Hero loop, 9 seconds. Phases:
 * 0 rest, 1 cursor on Approve, 2 pressed (Maya), 3 Priya rises into featured, 4 toast Maya, 5 toast out,
 * 6 cursor on Approve, 7 pressed (Priya), 8 Sam rises, 9 toast Priya, 10 toast out, 11 crossfade reset.
 */
export const HERO_OFFSETS = [1200, 2000, 2400, 2800, 5500, 6000, 6500, 6800, 7100, 8400, 8600];
export const HERO_LOOP_MS = 9000;

const ease = [0.22, 1, 0.36, 1] as const;
const spring = { type: 'spring', stiffness: 380, damping: 26 } as const;

function Roll({ value, animate }: { value: number; animate: boolean }) {
  return (
    <span className="lp-roll">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={value}
          initial={animate ? { y: '100%', opacity: 0 } : false}
          animate={{ y: 0, opacity: 1 }}
          exit={animate ? { y: '-100%', opacity: 0 } : { opacity: 0 }}
          transition={{ duration: 0.2, ease }}
        >{value}</motion.span>
      </AnimatePresence>
    </span>
  );
}

export function HeroDemo({ phase = 0, still = false }: { phase?: number; still?: boolean }) {
  const stage = phase < 3 ? 0 : phase < 8 ? 1 : 2;
  const pair = L.pairs[stage];
  const rows = L.pairs.slice(stage + 1, stage + 3);
  const counts = L.counts[stage];
  const pressed = phase === 2 || phase === 7;
  const cursorOn = phase === 1 || phase === 2 || phase === 6 || phase === 7;
  const toastPair = phase === 4 ? L.pairs[0] : phase === 9 ? L.pairs[1] : null;
  const shownToast = still ? L.pairs[0] : toastPair;
  const animate = !still;
  return (
    <VisualTray id="hero" sr={HERO.srDescription} className="lp-vis--hero">
      <motion.div animate={{ opacity: phase === 11 ? 0 : 1 }} transition={{ duration: 0.2 }}>
        <BrowserFrame url={V.url}>
          <div className="lp-frame__body">
            <div className="lp-org">
              <span className="lp-org__logo">{V.org.initial}</span>
              <div>
                <p className="lp-org__name">{V.org.name}</p>
                <p className="lp-org__meta">{V.org.members} {V.org.meta}</p>
              </div>
              <span className="lp-pill-static">{V.org.action}</span>
            </div>
            <div className="lp-tabs">
              <span data-active="true">{V.tabs[0].label} <Roll value={counts.suggested} animate={animate} /></span>
              <span>{V.tabs[1].label} <Roll value={counts.approved} animate={animate} /></span>
              <span>{V.tabs[2].label} <Roll value={counts.introduced} animate={animate} /></span>
            </div>
            <div className="lp-hd__list">
              <AnimatePresence initial={false} mode="popLayout">
                <motion.div
                  key={pair.id}
                  className="lp-match"
                  layout={animate}
                  initial={animate ? { opacity: 0, y: 18, scale: 0.98 } : false}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={animate ? { opacity: 0, y: -14, scale: 0.98, transition: { duration: 0.25, ease } } : { opacity: 0 }}
                  transition={spring}
                >
                  <div className="lp-match__head">
                    <span className="lp-avs"><Av {...pair.a} /><Av {...pair.b} /></span>
                    <span className="lp-match__names">{pair.names}</span>
                    <span className={`lp-fit lp-fit--${pair.tone}`}>{pair.fit}</span>
                  </div>
                  <p className="lp-match__reason">{pair.reason}</p>
                  <div className="lp-match__actions">
                    <span className="lp-fake-btn lp-fake-btn--primary" data-pressed={pressed}>
                      {pressed ? <><CheckIcon /> {L.approved}</> : V.featured.approve}
                    </span>
                    <span className="lp-fake-btn">{V.featured.skip}</span>
                    <CursorDot x={cursorOn ? 70 : 240} y={cursorOn ? 12 : 70} visible={cursorOn} tap={pressed} />
                  </div>
                </motion.div>
                {rows.map((r) => (
                  <motion.div
                    key={r.id}
                    layout={animate}
                    className="lp-row"
                    initial={animate ? { opacity: 0 } : false}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25, ease }}
                  >
                    <span>{r.names} · {r.topic}</span>
                    <span className={`lp-fit lp-fit--${r.tone}`}>{r.fit}</span>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        </BrowserFrame>
      </motion.div>
      <AnimatePresence>
        {shownToast && (
          <motion.div
            key={shownToast.id}
            className="lp-toast"
            initial={animate ? { opacity: 0, y: 12 } : false}
            animate={{ opacity: 1, y: 0, transition: { type: 'spring', stiffness: 420, damping: 24 } }}
            exit={{ opacity: 0, transition: { duration: 0.3 } }}
          >
            <span className="lp-toast__check"><CheckIcon /></span>
            {L.toastPrefix} {shownToast.short}
          </motion.div>
        )}
      </AnimatePresence>
    </VisualTray>
  );
}
