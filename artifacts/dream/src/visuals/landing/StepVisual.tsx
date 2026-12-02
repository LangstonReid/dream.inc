import { useEffect, useState } from 'react';
import { ONBOARDING_VISUAL } from '@/content/landing';
import { useReducedMotion, useTimeline } from '@/hooks/landing/motion';
import { INVITE_OFFSETS, InviteVisual } from './InviteVisual';
import { PhoneEntry } from './PhoneEntry';
import { MATCH_OFFSETS, MatchReveal } from './MatchReveal';
import { APPROVE_OFFSETS, ApproveQueue } from './ApproveQueue';
import { REPORT_OFFSETS, ReportVisual } from './ReportVisual';

/** Step 02 typing: 30 to 60ms per character, small random pauses at spaces. */
function TypingPhone({ playing }: { playing: boolean }) {
  const reduced = useReducedMotion();
  const text = ONBOARDING_VISUAL.answer;
  const [n, setN] = useState(reduced ? text.length : 0);
  const [done, setDone] = useState(reduced);
  useEffect(() => {
    if (reduced) { setN(text.length); setDone(true); return; }
    if (!playing) return;
    setN(0); setDone(false);
    let i = 0; let t = 0;
    const step = () => {
      i++; setN(i);
      if (i < text.length) {
        t = window.setTimeout(step, text[i - 1] === ' ' ? 70 + Math.random() * 90 : 30 + Math.random() * 30);
      } else {
        t = window.setTimeout(() => setDone(true), 450);
      }
    };
    t = window.setTimeout(step, 300);
    return () => clearTimeout(t);
  }, [playing, reduced, text]);
  return <PhoneEntry typed={n} done={done} caret={!reduced} />;
}

function Timed({ id, playing }: { id: string; playing: boolean }) {
  const reduced = useReducedMotion();
  const offsets = id === 'invite' ? INVITE_OFFSETS : id === 'find' ? MATCH_OFFSETS : id === 'approve' ? APPROVE_OFFSETS : REPORT_OFFSETS;
  const phase = useTimeline(offsets, playing);
  switch (id) {
    case 'invite': return <InviteVisual phase={phase} />;
    case 'find': return <MatchReveal phase={phase} />;
    case 'approve': return <ApproveQueue phase={phase} />;
    default: return <ReportVisual phase={phase} animate={!reduced} />;
  }
}

/** Plays its micro-interaction when `playing` turns true; replays on each re-entry or remount. */
export default function StepVisual({ id, playing }: { id: string; playing: boolean }) {
  return (
    <div className="lp-stepvis" data-step={id} data-playing={playing}>
      {id === 'share' ? <TypingPhone playing={playing} /> : <Timed id={id} playing={playing} />}
    </div>
  );
}
