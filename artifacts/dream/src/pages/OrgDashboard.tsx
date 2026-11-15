import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { EmptyState, EventMark, LineChart, Page, Stat } from '@/components/dream';
import { Avatar } from '@/components/dream';
import { useToast } from '@/hooks/use-toast';
import { useStore } from '@/lib/store';
import { eventPeople, getEvent, getEvents, getMatches, getPerson } from '@/lib/selectors';
import { organization } from '@/data/content';
import { signupSeries } from '@/data/signups';

export default function OrgDashboard() {
  const { state, update } = useStore();
  const { toast } = useToast();
  const evs = getEvents(state);
  const people = evs.flatMap((e) => eventPeople(e.id, state));
  const unique = Array.from(new Map(people.map((p) => [p.id, p])).values());
  const ms = getMatches(state);
  const pending = ms.filter((m) => m.status === 'pending').sort((a, b) => b.score - a.score);
  const series = signupSeries();
  const last14 = series.reduce((a, b) => a + b.count, 0);

  const decide = (id: string, status: 'accepted' | 'skipped') => {
    update((s) => ({ ...s, matchStatus: { ...s.matchStatus, [id]: status } }));
    toast({ title: status === 'accepted' ? 'Introduction sent' : 'Match skipped', description: status === 'accepted' ? 'Both people get a text with the reason.' : 'Neither person will see it.' });
  };

  return (
    <AppShell>
      <Page>
        <p className="eyebrow">{organization.name}</p>
        <h1 className="h2 mt-3">
          Your rooms, <em>this week.</em>
        </h1>

        <div className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <Stat label="People in the network" value={unique.length} note={`Across ${evs.length} events`} />
          <Stat label="Finished onboarding" value={unique.filter((p) => p.status === 'network').length} note={`${Math.round((unique.filter((p) => p.status === 'network').length / Math.max(1, unique.length)) * 1000) / 10}% of invited`} />
          <Stat label="Matches made" value={ms.filter((m) => m.status !== 'skipped').length} note={`${pending.length} waiting on you`} />
          <Stat label="Intros accepted" value={ms.filter((m) => m.status === 'accepted').length} />
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <section className="card p-6">
            <div className="flex items-end justify-between">
              <div>
                <p className="eyebrow">Sign-ups, last 14 days</p>
                <p className="mt-2 text-[28px] font-medium tabular-nums text-ink">{last14}</p>
              </div>
              <span className="badge">All events</span>
            </div>
            <div className="mt-6">
              <LineChart data={series} />
            </div>
          </section>

          <section className="card flex flex-col p-6">
            <div className="flex items-center justify-between">
              <p className="eyebrow">Needs you</p>
              <span className="badge">{pending.length}</span>
            </div>
            <ul className="mt-4 flex flex-col divide-y divide-line">
              {pending.slice(0, 4).map((m) => {
                const a = getPerson(state, m.aId);
                const b = getPerson(state, m.bId);
                const ev = getEvent(state, m.eventId);
                if (!a || !b) return null;
                return (
                  <li key={m.id} className="py-3" data-testid={`row-needs-${m.id}`}>
                    <div className="flex items-center gap-2">
                      <Avatar name={a.name} size={28} />
                      <Avatar name={b.name} size={28} className="-ml-3 ring-2 ring-[var(--card-surface)]" />
                      <p className="min-w-0 flex-1 truncate text-[14px] text-ink">
                        {a.name.split(' ')[0]} and {b.name.split(' ')[0]}
                      </p>
                      <span className="font-mono text-[12px] tabular-nums text-ink-muted">{m.score}</span>
                    </div>
                    <p className="mt-1 text-[13px] text-ink-muted">{ev?.name}</p>
                    <div className="mt-2 flex gap-2">
                      <button className="btn btn-ink btn-sm" onClick={() => decide(m.id, 'accepted')} data-testid={`button-accept-${m.id}`}>Accept</button>
                      <button className="btn btn-outline btn-sm" onClick={() => decide(m.id, 'skipped')} data-testid={`button-skip-${m.id}`}>Skip</button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {pending.length === 0 && <EmptyState sentence="Nothing waiting. Every match has been reviewed." className="mt-2 border-0 py-8" />}
            {pending.length > 4 && (
              <Link to={`/org/events/${pending[0].eventId}?tab=matches`} className="tlink mt-auto pt-4 text-[14px]">Review all {pending.length}</Link>
            )}
          </section>
        </div>

        <section className="mt-12">
          <div className="flex items-end justify-between gap-4">
            <h2 className="h3">Events</h2>
            <Link to="/org/events/new" className="btn btn-outline btn-sm" data-testid="button-new-event">New event</Link>
          </div>
          <ul className="card-flat mt-4 divide-y divide-line overflow-hidden">
            {evs.map((e) => {
              const ppl = eventPeople(e.id, state);
              const inNet = ppl.filter((p) => p.status === 'network').length;
              const em = ms.filter((m) => m.eventId === e.id);
              return (
                <li key={e.id}>
                  <Link to={`/org/events/${e.id}`} className="row-hover flex min-h-[76px] items-center gap-4 px-5 py-4" data-testid={`link-org-event-${e.id}`}>
                    <EventMark event={e} size={42} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[15px] font-medium text-ink">{e.name}</p>
                        {!e.active && <span className="badge">Paused</span>}
                      </div>
                      <p className="text-[13px] text-ink-muted">
                        {e.kind} · hosted by {e.host}
                      </p>
                    </div>
                    <div className="hidden gap-8 text-right sm:flex">
                      <div>
                        <p className="text-[15px] font-medium tabular-nums text-ink">{inNet}</p>
                        <p className="caption">in network</p>
                      </div>
                      <div>
                        <p className="text-[15px] font-medium tabular-nums text-ink">{em.filter((m) => m.status === 'accepted').length}</p>
                        <p className="caption">intros</p>
                      </div>
                    </div>
                    <ChevronRight size={18} className="text-ink-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </Page>
    </AppShell>
  );
}
