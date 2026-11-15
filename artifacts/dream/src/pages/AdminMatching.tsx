import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Avatar, EmptyState, Page } from '@/components/dream';
import { useToast } from '@/hooks/use-toast';
import { useStore } from '@/lib/store';
import { eventPeople, firstName, getEvent, getEvents, getManual, getPerson, timeAgo } from '@/lib/selectors';
import type { Person } from '@/data/types';
import { cn } from '@/lib/utils';
import {liveEnabled} from '@/lib/live/client';
import {CommunicationModeration} from '@/components/communication-moderation';

function Picker({ label, eventId, setEventId, personId, setPersonId, excludeEvent }: { label: string; eventId: string; setEventId: (v: string) => void; personId: string; setPersonId: (v: string) => void; excludeEvent?: string }) {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const evs = getEvents(state).filter((e) => e.id !== excludeEvent);
  const list = eventPeople(eventId, state)
    .filter((p) => p.status === 'network')
    .filter((p) => !q.trim() || `${p.name} ${p.dream} ${p.give}`.toLowerCase().includes(q.toLowerCase()))
    .slice(0, 30);
  const person = personId ? getPerson(state, personId) : undefined;

  return (
    <div className="card flex min-w-0 flex-col p-5 sm:p-6">
      <p className="eyebrow">{label}</p>
      <label className="sr-only" htmlFor={`ev-${label}`}>Event</label>
      <select id={`ev-${label}`} className="field mt-3" value={eventId} onChange={(e) => { setEventId(e.target.value); setPersonId(''); }} data-testid={`select-event-${label.toLowerCase().replace(/\s/g, '-')}`}>
        {evs.map((e) => (
          <option key={e.id} value={e.id}>{e.name}</option>
        ))}
      </select>
      {person ? (
        <div className="mt-5">
          <div className="flex items-center gap-3">
            <Avatar name={person.name} size={44} />
            <div className="min-w-0 flex-1">
              <p className="person-name">{person.name}</p>
              <p className="text-[13px] text-ink-muted">{person.bio}</p>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setPersonId('')} data-testid={`button-change-${label.toLowerCase().replace(/\s/g, '-')}`}>Change</button>
          </div>
          <p className="eyebrow mt-5">Dream</p>
          <p className="mt-1 text-[15px] text-ink-2">{person.dream}</p>
          <p className="eyebrow mt-4">Give</p>
          <p className="mt-1 text-[15px] text-ink-2">{person.give}</p>
        </div>
      ) : (
        <>
          <div className="relative mt-3">
            <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input className="field pl-10" placeholder="Search names, Dreams, Gives" value={q} onChange={(e) => setQ(e.target.value)} aria-label={`Search ${label}`} />
          </div>
          <ul className="mt-3 max-h-[340px] divide-y divide-line overflow-y-auto rounded-xl border border-line">
            {list.map((p: Person) => (
              <li key={p.id}>
                <button className="row-hover flex min-h-[56px] w-full items-center gap-3 px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-accent" onClick={() => setPersonId(p.id)} data-testid={`button-pick-${p.id}`}>
                  <Avatar name={p.name} size={30} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium text-ink">{p.name}</span>
                    <span className="block truncate text-[12px] text-ink-muted">{p.bio}</span>
                  </span>
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="caption px-3 py-4">Nobody matches that search.</li>}
          </ul>
        </>
      )}
    </div>
  );
}

function DemoAdminMatching() {
  const { state, update } = useStore();
  const { toast } = useToast();
  const evs = getEvents(state);
  const [evA, setEvA] = useState(evs[0]?.id ?? 'e1');
  const [evB, setEvB] = useState(evs[1]?.id ?? 'e2');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [intro, setIntro] = useState('');
  const pa = a ? getPerson(state, a) : undefined;
  const pb = b ? getPerson(state, b) : undefined;
  const draft = useMemo(
    () => (pa && pb ? `${firstName(pa.name)}, meet ${firstName(pb.name)}. ${firstName(pb.name)} ${pb.giveShort}, and you're ${pa.dreamShort}. ${firstName(pb.name)}, ${firstName(pa.name)} ${pa.giveShort}, which might help with ${pb.dreamShort}. You are in different rooms, so I wanted to make sure you met.` : ''),
    [pa, pb],
  );
  const recent = getManual(state);

  const setEventA = (v: string) => {
    setEvA(v);
    if (v === evB) setEvB(evs.find((e) => e.id !== v)?.id ?? evB);
  };

  return (
    <AppShell>
      <Page>
        <p className="eyebrow">Matching desk</p>
        <h1 className="h2 mt-3">
          Introduce people <em>across rooms.</em>
        </h1>
        <p className="mt-3 max-w-[56ch] text-[15px] text-ink-muted">Pick one person from each event. Read both sides, write the introduction, send it. Both get it by text and email.</p>

        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <Picker label="Person A" eventId={evA} setEventId={setEventA} personId={a} setPersonId={(v) => { setA(v); setIntro(''); }} />
          <Picker label="Person B" eventId={evB} setEventId={setEvB} personId={b} setPersonId={(v) => { setB(v); setIntro(''); }} excludeEvent={evA} />
        </div>

        <section className="card mt-4 p-5 sm:p-6">
          <label htmlFor="intro" className="label">The introduction</label>
          <textarea id="intro" rows={5} className="field" disabled={!pa || !pb} placeholder="Pick both people and a first draft appears here." value={intro || draft} onChange={(e) => setIntro(e.target.value)} data-testid="input-manual-intro" />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="caption">{pa && pb ? `${getEvent(state, evA)?.name} and ${getEvent(state, evB)?.name}` : 'Two people from two different events.'}</p>
            <button
              className="btn btn-ink"
              disabled={!pa || !pb || !(intro || draft).trim()}
              onClick={() => {
                if (!pa || !pb) return;
                update((s) => ({ ...s, manual: [{ id: `mm-${Date.now()}`, aId: pa.id, bId: pb.id, intro: (intro || draft).trim(), sentAt: new Date().toISOString(), by: 'You' }, ...s.manual] }));
                toast({ title: 'Introduction sent', description: `${firstName(pa.name)} and ${firstName(pb.name)} will get it by text and email.` });
                setA('');
                setB('');
                setIntro('');
              }}
              data-testid="button-send-manual"
            >
              Send introduction
            </button>
          </div>
        </section>

        <section className="mt-12">
          <h2 className="h3">Recent manual matches</h2>
          {recent.length === 0 ? (
            <EmptyState className="mt-4" sentence="No manual introductions yet." />
          ) : (
            <ul className="card-flat mt-4 divide-y divide-line overflow-hidden">
              {recent.map((m, i) => {
                const x = getPerson(state, m.aId);
                const y = getPerson(state, m.bId);
                if (!x || !y) return null;
                return (
                  <li key={m.id} className={cn('px-5 py-4', i === 0 && m.by === 'You' && 'bg-paper-2')} data-testid={`row-manual-${m.id}`}>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="flex items-center gap-2"><Avatar name={x.name} size={26} /><span className="text-[14px] font-medium text-ink">{x.name}</span></span>
                      <span className="text-ink-muted" aria-hidden>↔</span>
                      <span className="flex items-center gap-2"><Avatar name={y.name} size={26} /><span className="text-[14px] font-medium text-ink">{y.name}</span></span>
                      <span className="ml-auto font-mono text-[11px] text-ink-muted">{timeAgo(m.sentAt)} · {m.by}</span>
                    </div>
                    <p className="mt-2 text-[14px] text-ink-muted">{m.intro}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </Page>
    </AppShell>
  );
}

export default function AdminMatching() {
  return liveEnabled?<CommunicationModeration/>:<DemoAdminMatching/>;
}
