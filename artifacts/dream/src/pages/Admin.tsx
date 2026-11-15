import { AppShell } from '@/components/app-shell';
import { Avatar, Page, Stat } from '@/components/dream';
import { useStore } from '@/lib/store';
import { getEvents, getMatches, getMe, getPerson } from '@/lib/selectors';
import { organizerBoard } from '@/data/content';
import { people } from '@/data/people';
import { cn } from '@/lib/utils';

export default function Admin() {
  const { state } = useStore();
  const evs = getEvents(state);
  const ms = getMatches(state);
  const accepted = ms.filter((m) => m.status === 'accepted');

  const byPerson = new Map<string, number>();
  accepted.forEach((m) => {
    byPerson.set(m.aId, (byPerson.get(m.aId) ?? 0) + 1);
    byPerson.set(m.bId, (byPerson.get(m.bId) ?? 0) + 1);
  });
  const attendeeBoard = [...byPerson.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7);

  const themes = new Map<string, number>();
  [...people.slice(1), getMe(state)].forEach((p) => themes.set(p.theme, (themes.get(p.theme) ?? 0) + 1));
  const cloud = [...themes.entries()].sort((a, b) => b[1] - a[1]);
  const max = cloud[0]?.[1] ?? 1;
  const min = cloud[cloud.length - 1]?.[1] ?? 1;
  // Interleave so big words sit in the middle.
  const arranged = cloud.reduce<[string, number][]>((acc, w, i) => (i % 2 ? [...acc, w] : [w, ...acc]), []);

  return (
    <AppShell>
      <Page>
        <p className="eyebrow">Super admin</p>
        <h1 className="h2 mt-3">
          Every room, <em>at once.</em>
        </h1>

        <div className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <Stat label="Events" value={evs.length} note={`${evs.filter((e) => e.active).length} active`} />
          <Stat label="People" value={people.length} note={`${people.filter((p) => p.status === 'network').length} in a network`} />
          <Stat label="Matches" value={ms.length} note={`${ms.filter((m) => m.status === 'pending').length} awaiting review`} />
          <Stat label="Intros accepted" value={accepted.length} note={`${Math.round((accepted.length / Math.max(1, ms.length)) * 1000) / 10}% of all matches`} />
        </div>

        <section className="card card-lg mt-4 p-6 sm:p-10">
          <div className="flex items-end justify-between">
            <p className="eyebrow">What people are dreaming about</p>
            <p className="caption">{people.length} Dreams</p>
          </div>
          <div className="mt-8 flex flex-wrap items-baseline justify-center gap-x-6 gap-y-3 text-center" data-testid="word-cloud">
            {arranged.map(([w, n], i) => {
              const t = max === min ? 1 : (n - min) / (max - min);
              return (
                <span key={w} className={cn('font-display leading-[1.05] tracking-[-0.025em]', t > 0.5 ? 'text-ink' : 'text-ink-muted', i % 3 === 1 && 'italic')} style={{ fontSize: Math.round(18 + t * 46) }} title={`${n} Dreams`}>
                  {w}
                </span>
              );
            })}
          </div>
        </section>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <section className="card p-6">
            <p className="eyebrow">Organizers by intros accepted</p>
            <ol className="mt-4 divide-y divide-line">
              {organizerBoard.map((o, i) => (
                <li key={o.name} className="flex min-h-[56px] items-center gap-3 py-2.5">
                  <span className="w-5 font-mono text-[12px] text-ink-muted">{i + 1}</span>
                  <Avatar name={o.name} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-ink">{o.name}</p>
                    <p className="truncate text-[13px] text-ink-muted">{o.org}</p>
                  </div>
                  <span className="font-mono text-[15px] tabular-nums text-ink">{o.intros}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="card p-6">
            <p className="eyebrow">Attendees by matches accepted</p>
            <ol className="mt-4 divide-y divide-line">
              {attendeeBoard.map(([id, n], i) => {
                const p = getPerson(state, id);
                if (!p) return null;
                return (
                  <li key={id} className="flex min-h-[56px] items-center gap-3 py-2.5">
                    <span className="w-5 font-mono text-[12px] text-ink-muted">{i + 1}</span>
                    <Avatar name={p.name} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium text-ink">{p.name}</p>
                      <p className="truncate text-[13px] text-ink-muted">{p.bio}</p>
                    </div>
                    <span className="font-mono text-[15px] tabular-nums text-ink">{n}</span>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      </Page>
    </AppShell>
  );
}
