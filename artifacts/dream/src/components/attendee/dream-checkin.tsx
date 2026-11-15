import { X } from 'lucide-react';
import { useStore } from '@/lib/store';
import { DAY, type DreamStatus } from '@/lib/community-analytics';
import type { LocalAccount } from '@/lib/attendee/types';

/** One optional question per dream, at most once every fourteen days. */
export function DreamCheckinBanner({ account }: { account: LocalAccount }) {
  const { state, update } = useStore();
  const now = Date.now();
  const due = account.memberships.flatMap((membership) => membership.profile.dreams.map((dream) => ({
    dream, membership, key: `${account.id}:${membership.eventId}:${dream.id}`,
  }))).find(({ dream, membership, key }) => {
    const checkin = state.dreamCheckins[key];
    const achieved = membership.outcomes?.some((outcome) => outcome.kind === 'dream-achieved' && outcome.dreamText === dream.text);
    return !achieved && checkin?.status !== 'done' && checkin?.status !== 'not_relevant'
      && now - Date.parse(checkin?.promptedAt ?? membership.completedAt) >= 14 * DAY;
  });
  if (!due) return null;
  const answer = (status?: DreamStatus) => update((current) => {
    const previous = current.dreamCheckins[due.key];
    return { ...current, dreamCheckins: { ...current.dreamCheckins, [due.key]: {
      status: status ?? previous?.status ?? 'open',
      at: status ? new Date().toISOString() : previous?.at ?? due.membership.completedAt,
      promptedAt: new Date().toISOString(), source: 'self_report',
    } } };
  });
  return (
    <section className="mb-6 rounded-2xl border border-line bg-accent-soft p-4 sm:p-5" aria-labelledby="checkin-heading" data-testid="dream-checkin">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">A quick check-in</p>
          <h2 id="checkin-heading" className="mt-1 text-[17px] font-medium">How is this dream going?</h2>
        </div>
        <button type="button" className="icon-btn h-8 w-8 shrink-0 border-transparent" onClick={() => answer()} aria-label="Ask about this dream again in 14 days"><X size={16} /></button>
      </div>
      <p className="mt-2 text-[14px] leading-relaxed">{due.dream.text}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {([['open', 'Still working on it'], ['in_progress', 'Making progress'], ['done', 'Done'], ['not_relevant', 'Not relevant anymore']] as const).map(([status, label]) => (
          <button type="button" key={status} className="btn btn-outline btn-sm bg-paper" onClick={() => answer(status)} data-testid={`checkin-${status}`}>{label}</button>
        ))}
      </div>
      <p className="mt-3 text-[12px] text-ink-muted">Optional and self-reported. Your answer contributes to community progress counts and stays in this browser demo.</p>
    </section>
  );
}
