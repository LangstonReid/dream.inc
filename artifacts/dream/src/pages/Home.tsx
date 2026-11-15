import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Cascade, EmptyState, EventMark, Eyebrow, Page } from '@/components/dream';
import { MatchCard } from '@/components/match-card';
import { DreamGiveEditor } from '@/components/dream-give-editor';
import { useStore } from '@/lib/store';
import { eventPeople, firstName, getEvent, getMe, isNew, myMatches } from '@/lib/selectors';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function Home() {
  const { state } = useStore();
  const me = getMe(state);
  const [edit, setEdit] = useState<'dream' | 'give' | null>(null);
  const all = myMatches(state);
  const fresh = all.filter(isNew).slice(0, 3);
  const newList = fresh.length ? fresh : all.slice(0, 2);
  const joined = me.eventIds.map((id) => getEvent(state, id)).filter((e): e is NonNullable<typeof e> => !!e);

  return (
    <AppShell>
      <Page>
        <Eyebrow>{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</Eyebrow>
        <h1 className="h2 mt-3">
          {greeting()}, <em>{firstName(me.name)}.</em>
        </h1>
        <p className="mt-3 text-[16px] text-ink-muted">
          {fresh.length > 0 ? `${fresh.length} new ${fresh.length === 1 ? 'person' : 'people'} can help with your Dream.` : 'Your next round of matches lands this week.'}
        </p>

        <section className="mt-10 grid gap-4 md:grid-cols-2">
          {([
            ['dream', 'Your dream', me.dream],
            ['give', 'Your give', me.give],
          ] as const).map(([k, label, text]) => (
            <div key={k} className="card flex flex-col p-6" data-testid={`card-my-${k}`}>
              <div className="flex items-center justify-between">
                <p className="eyebrow">{label}</p>
                <button className="btn btn-ghost btn-sm -mr-3 -mt-2" onClick={() => setEdit(k)} data-testid={`button-edit-${k}`}>Edit</button>
              </div>
              <p className="mt-2 text-[16px] leading-[1.6] text-ink-2">{text}</p>
              {k === 'give' && <span className="badge mt-4 self-start">{me.giveCategory}</span>}
            </div>
          ))}
        </section>

        <section className="mt-12">
          <div className="flex items-end justify-between">
            <h2 className="h3">Your events</h2>
            <span className="eyebrow">{joined.length} joined</span>
          </div>
          <ul className="card-flat mt-4 divide-y divide-line overflow-hidden">
            {joined.map((e) => (
              <li key={e.id}>
                <Link to={`/i/${e.token}`} className="row-hover flex min-h-[72px] items-center gap-4 px-5 py-4" data-testid={`link-event-${e.id}`}>
                  <EventMark event={e} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-medium text-ink">{e.name}</p>
                    <p className="text-[13px] text-ink-muted">
                      {e.kind} · {e.dateLabel} · {eventPeople(e.id).filter((p) => p.status === 'network').length} in the network
                    </p>
                  </div>
                  <ChevronRight size={18} className="text-ink-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-12">
          <div className="flex items-end justify-between">
            <h2 className="h3">New for you</h2>
            <Link to="/matches" className="tlink text-[14px]" data-testid="link-all-matches">All matches</Link>
          </div>
          <div className="mt-4 flex flex-col gap-4">
            {newList.length === 0 ? (
              <EmptyState sentence="Nothing new yet. Your next matches arrive with the next round." action={{ label: 'Sharpen my Dream', onClick: () => setEdit('dream') }} />
            ) : (
              newList.map((m, i) => (
                <Cascade key={m.id} index={i}>
                  <MatchCard match={m} />
                </Cascade>
              ))
            )}
          </div>
        </section>
      </Page>
      <DreamGiveEditor key={`d-${edit}`} which="dream" open={edit === 'dream'} onOpenChange={(v) => setEdit(v ? 'dream' : null)} />
      <DreamGiveEditor key={`g-${edit}`} which="give" open={edit === 'give'} onOpenChange={(v) => setEdit(v ? 'give' : null)} />
    </AppShell>
  );
}
