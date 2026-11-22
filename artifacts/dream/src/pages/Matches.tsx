import { useMemo } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, ChevronRight, Undo2 } from 'lucide-react';
import { Avatar, Page } from '@/components/dream';
import { NoProfile, PortalShell, usePortal } from '@/components/attendee/portal-shell';
import { liveEnabled } from '@/lib/live/client';
import { useLiveAttendeeMatches } from '@/lib/live/matches';
import { useToast } from '@/hooks/use-toast';
import { useStore, type StoreState } from '@/lib/store';
import { patchAccount, patchMembership } from '@/lib/attendee/account';
import { displayName, summaryLine, type LocalMatch } from '@/lib/attendee/matching';
import { computeAccountMatches, hasOutcome, personFromRouteId, threadFor, toggleOutcome, type AccountMatch, type MatchContext } from '@/lib/attendee/portfolio';
import { getEvent, timeAgo } from '@/lib/selectors';
import { cn } from '@/lib/utils';
import type { LocalAccount } from '@/lib/attendee/types';

const evName = (s: StoreState, id: string) => getEvent(s, id)?.name ?? 'An event you joined';

function DirectionTag({ m }: { m: LocalMatch }) {
  return (
    <span className={cn('badge', m.direction === 'help-you' ? 'badge-soft' : '')}>
      {m.direction === 'help-you' ? 'Someone can help you' : 'You can help someone'}
    </span>
  );
}

function StrengthTag({ m }: { m: LocalMatch }) {
  return <span className={cn('badge', m.strength === 'Strong' && 'badge-success')}>{m.strength}</span>;
}

type ResponseState = { working: boolean; failed: boolean };
const responseError = 'That did not go through. Try again.';
const waitingOn = (name: string) => `You said yes. Waiting on ${name.trim().split(/\s+/)[0] || 'the other person'}.`;

function MatchRow({ am, active, accepted, names, response, respond }: { am: AccountMatch; active: boolean; accepted: boolean; names: string[]; response?:ResponseState; respond?:(id:string,accept:boolean)=>Promise<boolean> }) {
  const m = am.best.match;
  const answer = (yes:boolean) => { void respond?.(m.id,yes); };
  return (
    <li>
      <Link to={`/matches/${m.person.id}?event=${encodeURIComponent(am.best.eventId)}`} className={cn('card-flat flex items-start gap-3 p-4 transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-accent', active && 'border-accent')} data-testid={`card-match-${m.person.id}`}>
        <Avatar name={m.person.name} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="person-name truncate text-[19px]">{m.intro ? m.person.name : displayName(m.person.name)}</p>
            <span className="shrink-0 font-mono text-[11px] text-ink-muted">{timeAgo(m.createdAt)}</span>
          </div>
          <p className="mt-0.5 line-clamp-2 text-[14px] text-ink-2">{summaryLine(m)}</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <DirectionTag m={m} />
            <StrengthTag m={m} />
            {(m.intro || accepted) && <span className="badge">{m.intro ? m.intro.declined ? 'You passed' : m.intro.unlocked ? 'Introduced' : m.intro.accepted ? 'You said yes' : 'Waiting for your yes' : 'Accepted'}</span>}
          </div>
          <p className="mt-2 truncate font-mono text-[11px] uppercase tracking-[0.06em] text-ink-muted" data-testid={`text-match-events-${m.person.id}`}>{names.join(' · ')}</p>
        </div>
        <ChevronRight size={18} className="mt-3 shrink-0 text-ink-muted" />
      </Link>
      {m.intro?.unlocked && <p className="mt-2 text-[14px] text-ink-2">{m.intro.email}{Object.entries(m.intro.links).map(([key,url])=><span key={key}> · <a href={profileHref(url)} target="_blank" rel="noreferrer">{url}</a></span>)}</p>}
      {m.intro && !m.intro.declined && <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
        {m.intro.unlocked
          ? <Link className="btn btn-accent h-[52px] flex-1 text-[15px]" to={`/messages/${m.intro.conversationId??m.id}`}>Say hello</Link>
          : <>{m.intro.accepted
            ? <p className="flex-1 text-[14px] text-ink-2" role="status">{waitingOn(m.person.name)}</p>
            : <button className="btn btn-accent h-[52px] flex-1 text-[15px]" disabled={response?.working} onClick={()=>answer(true)}>{response?.working?'Saving…':'Yes, introduce us'}</button>}
            <button className="btn btn-outline h-[52px] flex-1" disabled={response?.working} onClick={()=>answer(false)}>Not now</button></>}
      </div>}
      {response?.failed && <p className="mt-2 text-[14px] text-red-800" role="alert">{responseError}</p>}
    </li>
  );
}

function profileHref(value:string):string|undefined {
  try {
    const url=new URL(/^https?:\/\//i.test(value)?value:`https://${value}`);
    return ['https:','http:'].includes(url.protocol)?url.href:undefined;
  } catch { return undefined; }
}

function Detail({ am, ctx, account, onPick, live }: { am: AccountMatch; ctx: MatchContext; account: LocalAccount; onPick: (eventId: string) => void; live?:{response?:ResponseState;respond:(accept:boolean)=>Promise<boolean>} }) {
  const { state, update } = useStore();
  const nav = useNavigate();
  const { toast } = useToast();
  const m = ctx.match;
  const membership = account.memberships.find((x) => x.eventId === ctx.eventId);
  const first = m.person.name.split(' ')[0];
  const ownThread = membership?.accepted[m.person.id];
  const anyThread = threadFor(account, m.person.id);
  if (!membership) return null;
  const outcome = m.direction === 'help-you'
    ? { kind: 'dream-achieved' as const, personId: m.person.id, dreamText: m.mine }
    : { kind: 'helped-other' as const, personId: m.person.id, dreamText: m.theirs };
  const done = hasOutcome(membership, outcome.kind, outcome.personId, outcome.dreamText);

  const accept = () => {
    if(live&&m.intro?.unlocked){nav(`/messages/${m.intro.conversationId??m.id}`);return;}
    if(live&&(m.intro?.declined||m.intro?.accepted))return;
    if(live){void live.respond(true);return;}
    // One conversation per person: reuse an existing thread from any event so no messages are lost.
    const tid = anyThread ?? `tx-${account.id}-${m.person.id}`;
    if (!ownThread) {
      update((s) => {
        let next = s;
        if (!s.extraThreads.some((t) => t.id === tid)) {
          next = { ...next, extraThreads: [...next.extraThreads, { id: tid, matchId: m.id, personId: m.person.id, unread: false, messages: [] }] };
        }
        if (!next.extraMatches.some((x) => x.id === m.id)) {
          next = { ...next, extraMatches: [...next.extraMatches, { id: m.id, eventId: membership.eventId, aId: `acct:${account.id}`, bId: m.person.id, score: Math.round(m.score * 10), reason: summaryLine(m), status: 'accepted', createdAt: new Date().toISOString(), filled: false }] };
        }
        next = patchAccount(next, account.id, (a) => ({ ...a, threadIds: a.threadIds.includes(tid) ? a.threadIds : [...a.threadIds, tid] }));
        return patchMembership(next, account.id, membership.eventId, (mm) => ({ ...mm, accepted: { ...mm.accepted, [m.person.id]: tid } }));
      });
    }
    nav(`/messages/${tid}`);
  };

  const notNow = () => {
    if(live){void live.respond(false).then(ok=>{if(ok)nav('/matches');});return;}
    update((s) => patchMembership(s, account.id, membership.eventId, (mm) => ({ ...mm, dismissed: [...mm.dismissed, m.person.id], dismissedTopics: [...mm.dismissedTopics, m.topic] })));
    toast({ title: `Hidden ${first} for ${evName(state, ctx.eventId)}`, description: 'Similar matches in that community will rank lower. Saved on this device only.' });
    nav('/matches');
  };

  const flipOutcome = () => {
    update((s) => patchMembership(s, account.id, membership.eventId, (mm) => toggleOutcome(mm, outcome)));
    toast({ title: done ? 'Outcome removed' : outcome.kind === 'dream-achieved' ? 'Dream marked achieved' : `Logged: you helped ${first}`, description: 'Self-reported. Saved on this device only.' });
  };

  return (
    <article className="card p-5 sm:p-7" data-testid="detail-match">
      <Link to="/matches" className="btn btn-ghost btn-sm -ml-3 mb-3 lg:hidden"><ArrowLeft size={16} /> All matches</Link>
      <div className="flex items-center gap-4">
        <Avatar name={m.person.name} size={56} />
        <div className="min-w-0">
          <h2 className="person-name text-[26px]">{m.intro ? m.person.name : displayName(m.person.name)}</h2>
          <p className="text-[14px] text-ink-muted">{m.person.giveShort.charAt(0).toUpperCase() + m.person.giveShort.slice(1)}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5"><DirectionTag m={m} /><StrengthTag m={m} /></div>
      {am.contexts.length > 1 ? (
        <div className="mt-4 rounded-2xl border border-line p-3" data-testid="panel-match-contexts">
          <p className="text-[13px] text-ink-muted">You share {am.contexts.length} communities with {first}. Showing the match from:</p>
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Community for this match">
            {am.contexts.map((c) => (
              <button key={c.eventId} type="button" className="chip min-h-[36px] py-1 text-[13px]" data-active={c.eventId === ctx.eventId ? 'true' : 'false'} aria-pressed={c.eventId === ctx.eventId} onClick={() => onPick(c.eventId)} data-testid={`button-context-${c.eventId}`}>{evName(state, c.eventId)}</button>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-3 text-[13px] text-ink-muted" data-testid="text-match-event">Through {evName(state, ctx.eventId)}</p>
      )}
      <dl className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-accent-soft p-4">
          <dt className="eyebrow">{m.direction === 'help-you' ? 'Your dream' : 'Your give'}</dt>
          <dd className="mt-1.5 text-[15px] leading-[1.5] text-ink">{m.mine}</dd>
        </div>
        {(!live || m.intro?.unlocked) && <div className="rounded-2xl bg-paper-2 p-4">
          <dt className="eyebrow">{m.direction === 'help-you' ? `${first}'s give` : `${first}'s dream`}</dt>
          <dd className="mt-1.5 text-[15px] leading-[1.5] text-ink-2">{m.theirs}</dd>
        </div>}
      </dl>
      <div className="mt-5 border-b border-line pb-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {live&&m.intro?.accepted&&!m.intro.unlocked&&!m.intro.declined
            ? <p className="flex-1 text-[15px] text-ink-2" role="status">{waitingOn(m.person.name)}</p>
            : <button className="btn btn-accent h-[52px] flex-1 text-[15px]" onClick={accept} disabled={!!live&&(!!m.intro?.declined||live.response?.working)} data-testid="button-accept-match">{live ? m.intro?.declined ? 'You passed' : m.intro?.unlocked ? 'Say hello' : live.response?.working ? 'Saving…' : 'Yes, introduce us' : ownThread || anyThread ? 'Open conversation' : 'Accept'}</button>}
          {!ownThread && (!live || !m.intro?.declined&&!m.intro?.unlocked) && <button className="btn btn-outline h-[52px] flex-1" onClick={notNow} disabled={live?.response?.working} data-testid="button-not-now">Not now</button>}
        </div>
        {live?.response?.failed && <p className="mt-2 text-[14px] text-red-800" role="alert">{responseError}</p>}
      </div>
      <section className="mt-6">
        <h3 className="eyebrow">Why this is a match</h3>
        <p className="mt-2 text-[15px] leading-[1.6] text-ink-2" data-testid="text-explanation">{m.explanation}</p>
        {!live&&<p className="mt-2 text-[12px] text-ink-muted">Preview explanation, written from overlapping words in both profiles on this device.</p>}
      </section>
      <section className="mt-6 border-t border-line pt-5">
        <h3 className="eyebrow">About {first}</h3>
        <p className="mt-2 text-[15px] text-ink-2">{m.intro ? m.intro.unlocked ? <>{m.intro.email}{Object.entries(m.intro.links).map(([key,url])=><span key={key}> · <a href={profileHref(url)} target="_blank" rel="noreferrer">{url}</a></span>)}</> : '' : m.person.bio}</p>
        {!live&&<p className="mt-2 text-[13px] text-ink-muted">No links shared.</p>}
      </section>
      {ownThread && (
        <section className="mt-6 rounded-2xl border border-line bg-paper-2 p-4" data-testid="panel-outcome">
          <h3 className="eyebrow">How did it go?</h3>
          <p className="mt-1.5 text-[14px] text-ink-2">
            {done
              ? outcome.kind === 'dream-achieved' ? 'You marked this dream as achieved with help from ' + first + '.' : `You logged that you helped ${first} with this dream.`
              : outcome.kind === 'dream-achieved' ? `Did ${first} help you reach this dream? Only mark it once it actually happened.` : `Did you help ${first} make this dream possible? Only log it once it actually happened.`}
          </p>
          <button type="button" className={cn('btn btn-sm mt-3', done ? 'btn-ghost' : 'btn-outline')} onClick={flipOutcome} aria-pressed={done} data-testid="button-toggle-outcome">
            {done ? <><Undo2 size={14} /> Undo</> : <><Check size={14} /> {outcome.kind === 'dream-achieved' ? 'Mark my dream achieved' : `I helped ${first}`}</>}
          </button>
          <p className="mt-2 text-[12px] text-ink-muted">Self-reported, saved on this device only. Counts toward your progress on My Profile.</p>
        </section>
      )}
    </article>
  );
}

export default function Matches() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { state } = useStore();
  const { account } = usePortal();
  const live=useLiveAttendeeMatches(account?.id);
  const event = account ? getEvent(state, account.activeEventId) ?? getEvent(state, account.memberships[0]?.eventId ?? '') : undefined;
  // Only memberships matter here, not activeEventId, so switching profile context never reorders this list.
  const memberships = account?.memberships;
  const demoList = useMemo(() => (!liveEnabled && account && memberships ? computeAccountMatches({ id: account.id, memberships }) : []), [account?.id, memberships]); // eslint-disable-line react-hooks/exhaustive-deps
  const list=liveEnabled?live.matches:demoList;
  if (!account || !event || account.memberships.length === 0) return <NoProfile />;
  const personId = id ? personFromRouteId(account.id, id) : undefined;
  const am = personId ? list.find((x) => x.personId === personId) : undefined;
  const ctx = am ? am.contexts.find((c) => c.eventId === params.get('event')) ?? am.best : undefined;
  const many = account.memberships.length > 1;

  return (
    <PortalShell event={event}>
      <Page>
        <div className={cn(id && 'hidden lg:block')}>
          <p className="eyebrow">{many ? `Across ${account.memberships.length} communities` : 'Your community'}</p>
          <h1 className="h2 mt-2" data-testid="text-matches-title">All your matches</h1>
          <p className="mt-2 max-w-[60ch] text-[15px] text-ink-muted" data-testid="text-matches-sub">
            People from every community you have joined who could help with your dreams, or whom your gives could help. Each match shows where you met.
          </p>
        </div>
        <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <section className={cn(id && 'hidden lg:block')} aria-label="Your matches">
            {liveEnabled&&live.error&&<p role="alert" className="mb-4 text-[14px] text-red-800">{live.error}</p>}
            {list.length === 0 ? (
              <div className="card-flat px-6 py-12 text-center" data-testid="empty-matches">
                <p className="display text-[24px] leading-[1.25]">{liveEnabled&&live.loading?'Loading matches…':'No matches yet. We’ll notify you as soon as something lines up.'}</p>
                <p className="mx-auto mt-3 max-w-[40ch] text-[14px] text-ink-muted">Matches can take a little time as more people finish onboarding. Adding specific words to your dreams and gives helps too.</p>
                <Link to="/profile" className="btn btn-outline mt-6">Review my profile</Link>
              </div>
            ) : (
              <ul className="flex flex-col gap-3">
                {list.map((x) => <MatchRow key={x.key} am={x} active={x.personId === personId} accepted={liveEnabled?live.accepted.has(x.best.match.id):!!threadFor(account, x.personId)} names={x.contexts.map((c) => evName(state, c.eventId))} response={live.responses[x.best.match.id]} respond={liveEnabled?live.respond:undefined} />)}
              </ul>
            )}
            {!liveEnabled&&list.length > 0 && <p className="mt-4 text-[12px] text-ink-muted">Preview matching: ranked in your browser against sample attendees from each community you joined, only where your words and theirs overlap. Nobody is notified.</p>}
          </section>
          <section className={cn(!id && 'hidden lg:block')}>
            {am && ctx ? (
              <Detail key={`${am.key}-${ctx.eventId}`} am={am} ctx={ctx} account={account} live={liveEnabled?{response:live.responses[ctx.match.id],respond:accept=>live.respond(ctx.match.id,accept)}:undefined} onPick={(e) => setParams({ event: e }, { replace: true })} />
            ) : id ? (
              <div className="card-flat p-8 text-center">
                <p className="display text-[22px]">This match is no longer on your list.</p>
                <Link to="/matches" className="btn btn-outline mt-5">Back to matches</Link>
              </div>
            ) : (
              <div className="flex h-full min-h-[280px] items-center justify-center rounded-[20px] bg-paper-2 p-10">
                <p className="display max-w-[22ch] text-center text-[22px] leading-[1.3] text-ink-muted">Pick a match to see why you two should talk.</p>
              </div>
            )}
          </section>
        </div>
      </Page>
    </PortalShell>
  );
}
