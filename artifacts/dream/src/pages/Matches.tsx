import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { Avatar, Page } from '@/components/dream';
import { EventSwitcher, NoProfile, PortalShell, usePortal } from '@/components/attendee/portal-shell';
import { useToast } from '@/hooks/use-toast';
import { useStore } from '@/lib/store';
import { patchAccount, patchMembership } from '@/lib/attendee/account';
import { computeMatches, displayName, summaryLine, type LocalMatch } from '@/lib/attendee/matching';
import { timeAgo } from '@/lib/selectors';
import { cn } from '@/lib/utils';
import type { LocalAccount, Membership } from '@/lib/attendee/types';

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

function MatchRow({ m, active, accepted }: { m: LocalMatch; active: boolean; accepted: boolean }) {
  return (
    <li>
      <Link to={`/matches/${m.person.id}`} className={cn('card-flat flex items-start gap-3 p-4 transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-accent', active && 'border-accent')} data-testid={`card-match-${m.person.id}`}>
        <Avatar name={m.person.name} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="person-name truncate text-[19px]">{displayName(m.person.name)}</p>
            <span className="shrink-0 font-mono text-[11px] text-ink-muted">{timeAgo(m.createdAt)}</span>
          </div>
          <p className="mt-0.5 line-clamp-2 text-[14px] text-ink-2">{summaryLine(m)}</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <DirectionTag m={m} />
            <StrengthTag m={m} />
            {accepted && <span className="badge">Accepted</span>}
          </div>
        </div>
        <ChevronRight size={18} className="mt-3 shrink-0 text-ink-muted" />
      </Link>
    </li>
  );
}

function Detail({ m, account, membership }: { m: LocalMatch; account: LocalAccount; membership: Membership }) {
  const { update } = useStore();
  const nav = useNavigate();
  const { toast } = useToast();
  const first = m.person.name.split(' ')[0];
  const threadId = membership.accepted[m.person.id];

  const accept = () => {
    const tid = threadId ?? `tx-${account.id}-${m.person.id}`;
    if (!threadId) {
      update((s) => {
        let next = s;
        if (!s.extraThreads.some((t) => t.id === tid)) {
          next = {
            ...next,
            extraThreads: [...next.extraThreads, { id: tid, matchId: m.id, personId: m.person.id, unread: false, messages: [] }],
            extraMatches: next.extraMatches.some((x) => x.id === m.id)
              ? next.extraMatches
              : [...next.extraMatches, { id: m.id, eventId: membership.eventId, aId: `acct:${account.id}`, bId: m.person.id, score: Math.round(m.score * 10), reason: summaryLine(m), status: 'accepted', createdAt: new Date().toISOString(), filled: false }],
          };
        }
        next = patchAccount(next, account.id, (a) => ({ ...a, threadIds: a.threadIds.includes(tid) ? a.threadIds : [...a.threadIds, tid] }));
        return patchMembership(next, account.id, membership.eventId, (mm) => ({ ...mm, accepted: { ...mm.accepted, [m.person.id]: tid } }));
      });
    }
    nav(`/messages/${tid}`);
  };

  const notNow = () => {
    update((s) => patchMembership(s, account.id, membership.eventId, (mm) => ({ ...mm, dismissed: [...mm.dismissed, m.person.id], dismissedTopics: [...mm.dismissedTopics, m.topic] })));
    toast({ title: `Hidden ${first}`, description: 'Similar matches will rank lower. Preview: saved on this device only.' });
    nav('/matches');
  };

  return (
    <article className="card p-5 sm:p-7" data-testid="detail-match">
      <Link to="/matches" className="btn btn-ghost btn-sm -ml-3 mb-3 lg:hidden"><ArrowLeft size={16} /> All matches</Link>
      <div className="flex items-center gap-4">
        <Avatar name={m.person.name} size={56} />
        <div className="min-w-0">
          <h2 className="person-name text-[26px]">{displayName(m.person.name)}</h2>
          <p className="text-[14px] text-ink-muted">{m.person.giveShort.charAt(0).toUpperCase() + m.person.giveShort.slice(1)}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5"><DirectionTag m={m} /><StrengthTag m={m} /></div>
      <dl className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-accent-soft p-4">
          <dt className="eyebrow">{m.direction === 'help-you' ? 'Your dream' : 'Your give'}</dt>
          <dd className="mt-1.5 text-[15px] leading-[1.5] text-ink">{m.mine}</dd>
        </div>
        <div className="rounded-2xl bg-paper-2 p-4">
          <dt className="eyebrow">{m.direction === 'help-you' ? `${first}'s give` : `${first}'s dream`}</dt>
          <dd className="mt-1.5 text-[15px] leading-[1.5] text-ink-2">{m.theirs}</dd>
        </div>
      </dl>
      <section className="mt-6">
        <h3 className="eyebrow">Why this is a match</h3>
        <p className="mt-2 text-[15px] leading-[1.6] text-ink-2" data-testid="text-explanation">{m.explanation}</p>
        <p className="mt-2 text-[12px] text-ink-muted">Preview explanation, written from overlapping words in both profiles on this device.</p>
      </section>
      <section className="mt-6 border-t border-line pt-5">
        <h3 className="eyebrow">About {first}</h3>
        <p className="mt-2 text-[15px] text-ink-2">{m.person.bio}</p>
        <p className="mt-2 text-[13px] text-ink-muted">No links shared.</p>
      </section>
      <div className="sticky bottom-[calc(72px+env(safe-area-inset-bottom))] mt-6 flex flex-col gap-2 bg-surface pt-2 sm:flex-row lg:static">
        <button className="btn btn-accent h-[52px] flex-1 text-[15px]" onClick={accept} data-testid="button-accept-match">{threadId ? 'Open conversation' : 'Accept'}</button>
        {!threadId && <button className="btn btn-outline h-[52px] flex-1" onClick={notNow} data-testid="button-not-now">Not now</button>}
      </div>
    </article>
  );
}

export default function Matches() {
  const { id } = useParams();
  const { account, membership, event } = usePortal();
  const list = useMemo(() => (account && membership ? computeMatches(account.id, membership) : []), [account, membership]);
  if (!account || !membership || !event) return <NoProfile />;
  const active = id ? list.find((m) => m.person.id === id) : undefined;

  return (
    <PortalShell event={event}>
      <Page>
        <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between', id && 'hidden lg:flex')}>
          <div>
            <p className="eyebrow">Matches</p>
            <h1 className="h2 mt-2" data-testid="text-event-title">{event.name}</h1>
          </div>
          <EventSwitcher account={account} className="sm:w-[260px] lg:hidden" />
        </div>
        <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <section className={cn(id && 'hidden lg:block')} aria-label="Your matches">
            {list.length === 0 ? (
              <div className="card-flat px-6 py-12 text-center" data-testid="empty-matches">
                <p className="display text-[24px] leading-[1.25]">No matches yet. We&rsquo;ll notify you as soon as something lines up.</p>
                <p className="mx-auto mt-3 max-w-[40ch] text-[14px] text-ink-muted">Matches can take a little time as more people finish onboarding. Adding specific words to your dreams and gives helps too.</p>
                <Link to="/profile" className="btn btn-outline mt-6">Review my profile</Link>
              </div>
            ) : (
              <ul className="flex flex-col gap-3">
                {list.map((m) => <MatchRow key={m.id} m={m} active={m.person.id === id} accepted={!!membership.accepted[m.person.id]} />)}
              </ul>
            )}
            {list.length > 0 && <p className="mt-4 text-[12px] text-ink-muted">Preview matching: ranked in your browser against sample attendees, only where your words and theirs overlap. Nobody is notified.</p>}
          </section>
          <section className={cn(!id && 'hidden lg:block')}>
            {active ? (
              <Detail key={active.id} m={active} account={account} membership={membership} />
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
