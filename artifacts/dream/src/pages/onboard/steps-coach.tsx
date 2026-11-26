import { Check } from 'lucide-react';
import { OnboardFrame, PrimaryBar, StepHead } from '@/components/attendee/onboard-frame';
import { COACH_STEPS, coachOptions } from '@/lib/attendee/drafting';
import { cn } from '@/lib/utils';
import type { Step } from '@/lib/attendee/types';
import type { StepProps } from './types';
import {colivingDemo} from '@/lib/runtime-mode';

export function CoachStep({ draft, set, go, frame, ev, index }: StepProps & { index: number }) {
  const cfg = COACH_STEPS[index];
  const chosen = draft.coaching[cfg.key];
  const full = cfg.max > 1 && chosen.length >= cfg.max;

  const toggle = (id: string) =>
    set((d) => {
      const cur = d.coaching[cfg.key];
      let next: string[];
      if (cur.includes(id)) next = cur.filter((x) => x !== id);
      else if (cfg.max === 1) next = [id];
      else if (cur.length >= cfg.max) next = cur;
      else next = [...cur, id];
      return { ...d, coaching: { ...d.coaching, [cfg.key]: next } };
    });

  const next = () => go(index < 3 ? (`coach-${index + 2}` as Step) : 'drafting');

  return (
    <OnboardFrame {...frame} footer={<PrimaryBar label={index < 3 ? 'Continue' : 'Draft my goals'} onClick={next} disabled={chosen.length === 0} />}>
      <div data-tour="guided-questions" data-guide-protect={colivingDemo?'true':undefined}>
      <StepHead eyebrow={`${index + 1} of 4`} title={cfg.title} sub={cfg.max > 1 ? `Pick up to ${cfg.max}.` : 'Pick one.'} />
      <div className="flex flex-wrap gap-2.5" role="group" aria-label={cfg.title}>
        {coachOptions(index, ev.kind).map((o) => {
          const on = chosen.includes(o.id);
          const blocked = full && !on;
          return (
            <button
              key={o.id}
              type="button"
              role={cfg.max === 1 ? 'radio' : 'checkbox'}
              aria-checked={on}
              aria-disabled={blocked}
              onClick={() => toggle(o.id)}
              className={cn(
                'inline-flex min-h-[52px] items-center gap-2 rounded-2xl border px-4 py-3 text-left text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-accent',
                on ? 'border-accent bg-accent text-accent-foreground' : 'border-line bg-surface text-ink-2 hover:border-line-strong',
                blocked && 'opacity-50',
              )}
              data-testid={`chip-coach-${cfg.key}-${o.id}`}
            >
              {on && <Check size={15} strokeWidth={2.5} />}
              {o.label}
            </button>
          );
        })}
      </div>
      {full && <p className="mt-3 text-[13px] text-ink-muted" role="status">That is 2. Tap one again to swap it out.</p>}
      {cfg.key === 'situation' && (chosen.includes('other')||colivingDemo) && (
        <div className="mt-5">
          <label htmlFor="coach-other" className="label">In a few words <span className="font-normal text-ink-muted">optional</span></label>
          <input
            id="coach-other"
            className="field"
            maxLength={120}
            value={draft.coaching.other}
            onChange={(e) => set((d) => ({ ...d, coaching: { ...d.coaching, other: e.target.value } }))}
            placeholder="e.g. Opening a second location"
            data-testid="input-coach-other" data-tour={colivingDemo?'guide-dream-context':undefined}
          />
        </div>
      )}
      </div>
    </OnboardFrame>
  );
}
