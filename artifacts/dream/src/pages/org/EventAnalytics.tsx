import { useMemo } from 'react';
import { Stat } from '@/components/dream';
import { summarize } from '@/lib/attendee/funnel';
import type { DreamEvent } from '@/data/types';

const SCREEN_LABEL: Record<string, string> = {
  welcome: 'Welcome', mode: 'Choose a mode', typed: 'Own words', followups: 'Follow-ups',
  'coach-1': 'Coaching 1', 'coach-2': 'Coaching 2', 'coach-3': 'Coaching 3', 'coach-4': 'Coaching 4',
  review: 'Review dreams', background: 'Background', links: 'Optional links', how: 'How matching works', account: 'Create account',
};

function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}

export function EventAnalytics({ ev }: { ev: DreamEvent }) {
  const f = useMemo(() => summarize(ev.id), [ev.id]);
  const max = Math.max(1, ...f.reach.map((r) => r.sessions));
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[14px] text-ink-muted">Onboarding funnel recorded in this browser for {ev.name}. Counts only, no answers. A production version would aggregate across all devices.</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Stat label="Started" value={f.started} />
        <Stat label="Completed" value={f.completed} />
        <Stat label="Completion rate" value={f.rate === null ? 'n/a' : `${(f.rate * 100).toFixed(1)}%`} />
        <Stat label="Average time" value={f.avgMs === null ? 'n/a' : fmtDuration(f.avgMs)} />
      </div>
      {f.started === 0 ? (
        <div className="card-flat px-6 py-12 text-center">
          <p className="display text-[22px]">No onboarding sessions yet.</p>
          <p className="mt-2 text-[14px] text-ink-muted">Open the invite link to record one.</p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <section className="card p-6">
            <p className="eyebrow">Sessions reaching each screen</p>
            <ul className="mt-5 flex flex-col gap-2.5">
              {f.reach.map((r) => (
                <li key={r.screen} className="grid grid-cols-[120px_1fr_40px] items-center gap-3 text-[13px]">
                  <span className="truncate text-ink-2">{SCREEN_LABEL[r.screen] ?? r.screen}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-paper-3"><span className="block h-full origin-left rounded-full bg-accent" style={{ transform: `scaleX(${r.sessions / max})` }} /></span>
                  <span className="text-right font-mono tabular-nums text-ink">{r.sessions}</span>
                </li>
              ))}
            </ul>
          </section>
          <div className="flex flex-col gap-4">
            <section className="card p-6">
              <p className="eyebrow">Mode chosen</p>
              <dl className="mt-4 grid grid-cols-2 gap-3">
                <div><dt className="text-[13px] text-ink-muted">Own words</dt><dd className="font-mono text-[22px] text-ink">{f.modes.typed}</dd></div>
                <div><dt className="text-[13px] text-ink-muted">Coaching</dt><dd className="font-mono text-[22px] text-ink">{f.modes.coaching}</dd></div>
              </dl>
            </section>
            <section className="card p-6">
              <p className="eyebrow">Last screen before leaving</p>
              {f.dropoff.length === 0 ? (
                <p className="mt-3 text-[14px] text-ink-muted">Nobody has dropped off.</p>
              ) : (
                <ul className="mt-3 flex flex-col gap-1.5 text-[14px]">
                  {f.dropoff.map((d) => (
                    <li key={d.screen} className="flex justify-between"><span className="text-ink-2">{SCREEN_LABEL[d.screen] ?? d.screen}</span><span className="font-mono tabular-nums">{d.sessions}</span></li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[12px] text-ink-muted">Includes people still in progress.</p>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
