import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Avatar, Cascade, Chip, Dots, EmptyState, EventMark, Page } from '@/components/dream';
import { MatchCard, MatchPair } from '@/components/match-card';
import { useToast } from '@/hooks/use-toast';
import { useStore } from '@/lib/store';
import { firstName, getEvent, getMatches, getMe, getPerson, isNew, myMatches, otherId, threadForMatch } from '@/lib/selectors';
import { openingLine } from '@/data/threads';
import { cn } from '@/lib/utils';

type Filter = 'all' | 'saved' | 'new';
const PAGE = 6;

function Feed({ activeId }: { activeId?: string }) {
  const { state } = useStore();
  const [filter, setFilter] = useState<Filter>('all');
  const [shown, setShown] = useState(PAGE);
  const [loading, setLoading] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  const all = myMatches(state);
  const list = filter === 'saved' ? all.filter((m) => state.saved.includes(m.id)) : filter === 'new' ? all.filter(isNew) : all;
  const visible = list.slice(0, shown);
  const more = shown < list.length;

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && !loading) {
        setLoading(true);
        window.setTimeout(() => {
          setShown((n) => n + PAGE);
          setLoading(false);
        }, 650);
      }
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [more, loading]);

  const counts: Record<Filter, number> = { all: all.length, saved: all.filter((m) => state.saved.includes(m.id)).length, new: all.filter(isNew).length };

  return (
    <div>
      <div className="no-scrollbar -mx-6 flex gap-2 overflow-x-auto px-6 pb-1">
        {(['all', 'saved', 'new'] as Filter[]).map((f) => (
          <Chip key={f} active={filter === f} onClick={() => { setFilter(f); setShown(PAGE); }} testId={`chip-filter-${f}`}>
            {f === 'all' ? 'All' : f === 'saved' ? 'Saved' : 'New'}
            <span className="opacity-60 tabular-nums">{counts[f]}</span>
          </Chip>
        ))}
      </div>
      <div className="mt-6 flex flex-col gap-4">
        {visible.length === 0 ? (
          filter === 'saved' ? (
            <EmptyState sentence="Nothing saved yet. Tap the bookmark on anyone worth a second look." action={{ label: 'See all matches', onClick: () => setFilter('all') }} />
          ) : filter === 'new' ? (
            <EmptyState sentence="No new matches since your last visit." action={{ label: 'See all matches', onClick: () => setFilter('all') }} />
          ) : (
            <EmptyState sentence="Your first matches arrive after the host's next round." action={{ label: 'Edit my Dream', to: '/profile' }} />
          )
        ) : (
          visible.map((m, i) => (
            <Cascade key={m.id} index={i % PAGE}>
              <MatchCard match={m} active={m.id === activeId} />
            </Cascade>
          ))
        )}
        <div ref={sentinel} className="flex h-12 items-center justify-center">
          {more && loading && <Dots label="Loading more matches" />}
          {!more && visible.length > PAGE && <p className="caption">That is everyone for now.</p>}
        </div>
      </div>
    </div>
  );
}

function Detail({ id }: { id: string }) {
  const { state, update } = useStore();
  const nav = useNavigate();
  const { toast } = useToast();
  const m = getMatches(state).find((x) => x.id === id);
  const me = getMe(state);
  const them = m ? getPerson(state, otherId(m)) : undefined;
  const [text, setText] = useState(() => (them ? openingLine(firstName(them.name), them.giveShort, me.dreamShort) : ''));

  if (!m || !them) return <EmptyState sentence="This match is no longer here." action={{ label: 'Back to matches', to: '/matches' }} />;
  const ev = getEvent(state, m.eventId);
  const thread = threadForMatch(state, m.id);

  const send = () => {
    const body = text.trim();
    if (!body) return;
    const tid = thread?.id ?? `tx-${m.id}`;
    const msg = { id: `s-${Date.now()}`, from: 'me' as const, text: body, at: new Date().toISOString() };
    update((s) => ({
      ...s,
      extraThreads: thread || s.extraThreads.some((t) => t.id === tid) ? s.extraThreads : [...s.extraThreads, { id: tid, matchId: m.id, personId: them.id, unread: false, messages: [] }],
      sent: { ...s.sent, [tid]: [...(s.sent[tid] ?? []), msg] },
    }));
    toast({ title: `Sent to ${firstName(them.name)}`, description: 'They get it by text and email.' });
    nav(`/messages/${tid}`);
  };

  return (
    <div className="card card-lg p-6 sm:p-8" data-testid="panel-match-detail">
      <div className="flex items-center justify-between gap-3">
        <MatchPair a={me.name} b={them.name} size={44} />
        <span className="badge">Score {m.score}</span>
      </div>
      <h1 className="mt-6 font-display text-[32px] leading-[1.1] tracking-[-0.025em] text-ink" data-testid="text-match-name">{them.name}</h1>
      <p className="mt-2 text-[15px] text-ink-muted">{them.bio}</p>

      <div className="mt-6 rounded-2xl bg-paper-2 p-4">
        <p className="eyebrow">Why you were matched</p>
        <p className="mt-1.5 text-[15px] text-ink-2">
          <span className="font-medium text-ink">For:</span> {m.reason}.
        </p>
      </div>

      <dl className="mt-6 flex flex-col gap-6">
        <div>
          <dt className="eyebrow">Their give</dt>
          <dd className="mt-1.5 text-[16px] leading-[1.6] text-ink-2">{them.give}</dd>
        </div>
        <div>
          <dt className="eyebrow">Their dream</dt>
          <dd className="mt-1.5 text-[16px] leading-[1.6] text-ink-2">{them.dream}</dd>
        </div>
        <div>
          <dt className="eyebrow">Shared event</dt>
          <dd className="mt-2 flex items-center gap-3">
            {ev && <EventMark event={ev} size={28} />}
            <span className="text-[15px] text-ink">{ev?.name}</span>
          </dd>
        </div>
      </dl>

      <div className="mt-8 border-t border-line pt-6">
        {thread && thread.messages.length > 0 ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-[15px] text-ink-2">You already have a conversation going with {firstName(them.name)}.</p>
            <Link to={`/messages/${thread.id}`} className="btn btn-ink" data-testid="button-open-thread">Open conversation</Link>
          </div>
        ) : (
          <>
            <label htmlFor="intro" className="label">Your first message</label>
            <textarea id="intro" rows={4} className="field" value={text} onChange={(e) => setText(e.target.value)} data-testid="input-intro" />
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="caption">Written from why you matched. Change anything.</p>
              <button className="btn btn-ink" onClick={send} disabled={!text.trim()} data-testid="button-send-intro">Send</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function Matches() {
  const { id } = useParams();
  const { state } = useStore();
  const count = myMatches(state).length;

  return (
    <AppShell>
      <Page>
        {id ? (
          <Link to="/matches" className="btn btn-ghost -ml-4 mb-4 lg:hidden" data-testid="button-back-matches">
            <ArrowLeft size={16} /> All matches
          </Link>
        ) : null}
        <div className={cn(id && 'hidden lg:block')}>
          <p className="eyebrow">Matches</p>
          <h1 className="h2 mt-3">
            People in this room who can <em>help with that.</em>
          </h1>
          <p className="mt-3 text-[15px] text-ink-muted">{count} people across your events, newest first.</p>
        </div>
        <div className={cn('mt-8', id && 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-6')}>
          <div className={cn(id && 'hidden lg:block')}>
            <Feed activeId={id} />
          </div>
          {id && (
            <div className="lg:sticky lg:top-8 lg:self-start">
              <Detail key={id} id={id} />
            </div>
          )}
        </div>
      </Page>
    </AppShell>
  );
}

export function MiniPerson({ name, sub }: { name: string; sub: string }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar name={name} size={36} />
      <div className="min-w-0">
        <p className="person-name truncate text-[18px]">{name}</p>
        <p className="truncate text-[13px] text-ink-muted">{sub}</p>
      </div>
    </div>
  );
}
