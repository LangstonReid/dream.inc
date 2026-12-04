import { useMemo, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, Copy, Eye, MoreHorizontal, RotateCw, Search, UserMinus, UserPlus } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useCommunityMembers, type MemberProfile } from '@/lib/community-members';
import { ConfirmMember, InviteMemberDialog, MemberProfileDialog } from '@/components/organizer/MemberDialogs';
import { AppShell } from '@/components/app-shell';
import { Avatar, Chip, EmptyState, EventMark, Page, Stat } from '@/components/dream';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useToast } from '@/hooks/use-toast';
import { useStore } from '@/lib/store';
import { demoIntroductionState, eventPeople, getEvent, getMatches, getPerson } from '@/lib/selectors';
import { colivingDemo, demoMode } from '@/lib/runtime-mode';
import { buildReason, relevance } from '@/data/matches';
import type { DreamEvent, Match, Person, PersonStatus } from '@/data/types';
import { cn } from '@/lib/utils';
import { joinUrl } from './EventNew';
import { EventAnalytics } from './org/EventAnalytics';
import BrandingSettings from '@/components/organizer/BrandingSettings';
import {useGuideRowOrder} from '@/components/demo/guide-row-order';
import EventDetailsSettings from '@/components/organizer/EventDetailsSettings';
import { liveEnabled } from '@/lib/live/client';
import { useLiveRoomMatches } from '@/lib/live/matches';
import type { OrganizerMatch } from '@/lib/live/organizer-matching';
import { displayScore } from '@/lib/display-score';
import {
  EVENT_WORKSPACE_SECTIONS,
  eventWorkspacePath,
  eventWorkspaceSectionFromTab,
  eventWorkspaceTitle,
  type EventWorkspaceSection,
} from '@/lib/event-workspace-routes';

type Tab = 'people' | 'matches' | 'analytics' | 'settings';
import { InlineDemoInfo } from '@/components/demo/inline-info';
const STATUS_LABEL: Record<PersonStatus, string> = { invited: 'Invited', onboarding: 'Onboarding', network: 'In the network' };

function StatusBadge({ s }: { s: PersonStatus }) {
  return <span className={cn('badge', s === 'network' && 'badge-success')}>{STATUS_LABEL[s]}</span>;
}

function EventJoinLink({ ev }: { ev: DreamEvent }) {
  const [copied, setCopied] = useState(false);
  const url = joinUrl(ev.token);
  return (
    <div className="min-w-0 border-t border-line pt-4 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0 lg:w-[370px] lg:shrink-0" data-testid="banner-join-link" data-tour={demoMode?'guide-join-link':undefined} data-guide-protect={colivingDemo?'true':undefined}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Join link <InlineDemoInfo topic="join link"/></p>
          <p className="mt-1 text-[12px] text-ink-muted">Anyone with this link can take a seat.</p>
        </div>
        <button
          type="button"
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium text-ink transition-colors hover:bg-paper-3 focus-visible:outline-2 focus-visible:outline-accent"
          aria-label="Copy attendee join link"
          onClick={() => {
            navigator.clipboard?.writeText(url).catch(() => undefined);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
          }}
          data-testid="button-copy-banner-link"
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <a href={url} className="min-w-0 flex-1 truncate font-mono text-[12px] text-ink-2 underline decoration-line-strong underline-offset-2" title={url} data-testid="text-banner-join-url">{url}</a>
        <Link to={`/i/${ev.token}`} className="tlink shrink-0 text-[12px]">Preview the invite</Link>
      </div>
    </div>
  );
}

/* ---------------- People ---------------- */
function FirstEntry({ entries, fallback }: { entries?: string[]; fallback: string }) {
  const text = (entries ?? [fallback]).map(t => t.trim()).find(Boolean);
  if (!text) return <span className="text-ink-muted">Not shared</span>;
  return <span data-tour={demoMode?'guide-entry-text':undefined} className="line-clamp-3 break-words" title={text}>{text}</span>;
}

function RowActions({ m, onOpen, onAction }: { m: MemberProfile; onOpen: () => void; onAction: (kind: 'remove' | 'reinvite', m: MemberProfile) => void }) {
  const name = m.person.name;
  const later = (kind: 'remove' | 'reinvite') => window.setTimeout(() => onAction(kind, m), 0);
  return (
    <div className="inline-flex items-center gap-1.5">
      <button type="button" className="icon-btn" onClick={onOpen} aria-label={`View more about ${name}`} title="View more" data-testid={`button-view-member-${m.person.id}`}>
        <Eye size={17} />
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className="icon-btn" aria-label={`More actions for ${name}`} title="More actions" data-testid={`button-member-menu-${m.person.id}`}><MoreHorizontal size={17} /></button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="z-[280] min-w-[210px] rounded-xl border-line bg-paper p-1">
          <DropdownMenuItem className="min-h-10 cursor-pointer gap-2 rounded-lg text-[14px]" onSelect={onOpen}><Eye size={15} />View profile</DropdownMenuItem>
          {m.canReinvite && <DropdownMenuItem className="min-h-10 cursor-pointer gap-2 rounded-lg text-[14px]" onSelect={() => later('reinvite')} data-testid={`menu-reinvite-${m.person.id}`}><RotateCw size={15} />{demoMode ? 'Resend invitation (demo)' : 'Resend invitation'}</DropdownMenuItem>}
          {m.canRemove
            ? <DropdownMenuItem className="min-h-10 cursor-pointer gap-2 rounded-lg text-[14px]" onSelect={() => later('remove')} data-testid={`menu-remove-${m.person.id}`}><UserMinus size={15} />Remove member</DropdownMenuItem>
            : <DropdownMenuItem disabled className="min-h-10 gap-2 rounded-lg text-[13px]"><UserMinus size={15} />Protected organizer</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function PeopleCount({ ev, ppl }: { ev: DreamEvent; ppl: Person[] }) {
  const { profiles, loading, error } = useCommunityMembers(ev, ppl);
  return <span className="ml-1.5 opacity-60">{loading || error ? ppl.length : profiles.length}</span>;
}

function People({ ev, ppl, matchesMade, introsAccepted, suggested, waiting }: { ev: DreamEvent; ppl: Person[]; matchesMade: number | string; introsAccepted: number | string; suggested?:number; waiting?:number }) {
  const { toast } = useToast();
  const { profiles, loading, error, retry, act, busy } = useCommunityMembers(ev, ppl);
  const [q, setQ] = useState('');
  const [st, setSt] = useState<PersonStatus | 'all'>('all');
  const [viewId, setViewId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'remove' | 'reinvite'; id: string } | null>(null);
  const [inviting, setInviting] = useState(false);
  const all = profiles.map(m => m.person);
  const viewing = profiles.find(m => m.person.id === viewId) ?? null;
  const confirming = profiles.find(m => m.person.id === confirm?.id) ?? null;
  const community = colivingDemo ? 'this community' : ev.name;
  const list = profiles.filter(({ person: p }) => (st === 'all' || p.status === st) && (q.trim() === '' || `${p.name} ${p.email ?? ''} ${(p.dreamEntries ?? [p.dream]).join(' ')} ${(p.giveEntries ?? [p.give]).join(' ')}`.toLowerCase().includes(q.toLowerCase())));
  const startConfirm = (kind: 'remove' | 'reinvite', m: MemberProfile) => { setViewId(null); setConfirm({ kind, id: m.person.id }); };
  const runConfirm = async () => {
    if (!confirm || !confirming) return;
    try {
      await act({ operation: confirm.kind, personId: confirm.id });
      toast(confirm.kind === 'remove'
        ? { title: `${confirming.person.name} removed from ${community}`, description: 'Their Dream account and history are kept.' }
        : { title: demoMode ? 'Invitation marked as resent' : 'Invitation sent', description: demoMode ? 'Demo only. No email was sent.' : `Sent to ${confirming.person.email ?? confirming.person.name}.` });
      setConfirm(null);
    } catch (e) { toast({ title: confirm.kind === 'remove' ? 'Could not remove this member' : 'Could not resend the invitation', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
  };
  const invite = async (name: string, email: string) => {
    try {
      await act({ operation: 'invite', name, email });
      toast({ title: demoMode ? 'Invitation added as pending' : 'Invitation sent', description: demoMode ? 'Demo only. No email was sent.' : `Sent to ${email}.` });
      setInviting(false);
      return true;
    } catch (e) { toast({ title: 'Could not send the invitation', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); return false; }
  };
  const inviteBtn = <button type="button" className="btn btn-outline btn-sm shrink-0" onClick={() => setInviting(true)} data-testid="button-invite-member"><UserPlus size={15} />Invite a member</button>;
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-4" data-testid="people-summary-stats" data-tour={demoMode?'guide-people':undefined}>
        <Stat label="People" value={loading ? '…' : all.length} />
        <Stat label="In the network" value={loading ? '…' : all.filter((p) => p.status === 'network').length} />
        <Stat label={colivingDemo?'Suggested':'Matches made'} value={colivingDemo?suggested:matchesMade} note={colivingDemo?`${matchesMade} accepted by the team · ${waiting} awaiting review`:undefined} />
        <Stat label="Intros accepted" value={introsAccepted} />
      </div>
      {error ? (
        <div role="alert" className="card-flat mt-6 flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[15px] text-ink-2">Could not load members. {error instanceof Error ? error.message : ''}</p>
          <button className="btn btn-outline btn-sm" onClick={() => void retry()} data-testid="button-retry-members">Try again</button>
        </div>
      ) : loading ? (
        <div className="mt-6 flex flex-col gap-3" aria-busy="true" aria-label="Loading members">
          {[0, 1, 2, 3].map(i => <div key={i} className="card-flat h-[72px] animate-pulse bg-paper-2" />)}
        </div>
      ) : all.length === 0 ? (
        <>
          <div className="mt-6 flex justify-end">{inviteBtn}</div>
          <EmptyState className="mt-4" sentence={`No ${ev.attendeeLabel} yet. Send the link and they will show up here.`} action={{ label: 'Copy the join link', onClick: () => navigator.clipboard?.writeText(joinUrl(ev.token)).catch(() => undefined) }} />
        </>
      ) : (
        <>
          <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative lg:w-[320px]">
              <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input className="field pl-10" placeholder={`Search ${ev.attendeeLabel}, Dreams, Gives`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search people" data-testid="input-search-people" />
            </div>
            <div className="no-scrollbar -mx-6 flex flex-1 gap-2 overflow-x-auto px-6 lg:mx-0 lg:px-0">
              {(['all', 'network', 'onboarding', 'invited'] as const).map((s) => (
                <Chip key={s} active={st === s} onClick={() => setSt(s)} testId={`chip-status-${s}`}>
                  {s === 'all' ? 'All' : STATUS_LABEL[s]}
                  <span className="opacity-60 tabular-nums">{s === 'all' ? all.length : all.filter((p) => p.status === s).length}</span>
                </Chip>
              ))}
            </div>
            {inviteBtn}
          </div>
          {list.length === 0 ? (
            <EmptyState className="mt-6" sentence="Nobody matches that search." action={{ label: 'Clear filters', onClick: () => { setQ(''); setSt('all'); } }} />
          ) : (
            <>
          <div className="card mt-6 hidden overflow-hidden lg:block" data-tour={demoMode?'guide-people-list':undefined}>
            <table className="w-full table-fixed text-left text-[14px]">
              <thead className="bg-paper-2">
                <tr>
                  <th className="eyebrow w-[22%] px-5 py-3 font-normal">Name</th>
                  <th className="eyebrow w-[28%] px-5 py-3 font-normal">Dream</th>
                  <th className="eyebrow w-[28%] px-5 py-3 font-normal">Give</th>
                  <th className="eyebrow w-[11%] px-5 py-3 font-normal">Status</th>
                  <th className="eyebrow w-[11%] px-5 py-3 text-right font-normal">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((m, i) => { const p = m.person; return (
                  <tr key={p.id} className="row-hover border-t border-line align-top" data-testid={`row-person-${p.id}`}>
                    <td className="px-5 py-4">
                      <div className="flex items-start gap-3">
                        <Avatar name={p.name} size={32} />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{p.name}</p>
                          <p className="line-clamp-2 text-[13px] text-ink-muted">{p.bio || p.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-ink-2" data-tour={demoMode&&i===0?'guide-person-dreams':undefined}>{p.status === 'invited' ? <span className="text-ink-muted">Not written yet</span> : <FirstEntry entries={p.dreamEntries} fallback={p.dream} />}</td>
                    <td className="px-5 py-4 text-ink-2" data-tour={demoMode&&i===0?'guide-person-gives':undefined}>{p.status === 'invited' ? <span className="text-ink-muted">Not written yet</span> : <FirstEntry entries={p.giveEntries} fallback={p.give} />}</td>
                    <td className="px-5 py-4"><StatusBadge s={p.status} /></td>
                    <td className="px-5 py-3 text-right"><RowActions m={m} onOpen={() => setViewId(p.id)} onAction={startConfirm} /></td>
                  </tr>
                ); })}
              </tbody>
            </table>
          </div>
          <ul className="mt-6 flex flex-col gap-3 lg:hidden" data-tour={demoMode?'guide-people-list':undefined}>
            {list.map((m, i) => { const p = m.person; return (
              <li key={p.id} className="card p-5" data-testid={`card-person-${p.id}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={p.name} size={40} />
                    <div className="min-w-0">
                      <p className="person-name break-words">{p.name}</p>
                      <p className="line-clamp-2 text-[13px] text-ink-muted">{p.bio || p.email}</p>
                    </div>
                  </div>
                  <RowActions m={m} onOpen={() => setViewId(p.id)} onAction={startConfirm} />
                </div>
                <div className="mt-3"><StatusBadge s={p.status} /></div>
                {p.status !== 'invited' && (
                  <dl className="mt-4 flex flex-col gap-3 text-[14px]">
                    <div data-tour={demoMode&&i===0?'guide-person-dreams':undefined}><dt className="eyebrow">Dream</dt><dd className="mt-1 text-ink-2"><FirstEntry entries={p.dreamEntries} fallback={p.dream} /></dd></div>
                    <div data-tour={demoMode&&i===0?'guide-person-gives':undefined}><dt className="eyebrow">Give</dt><dd className="mt-1 text-ink-2"><FirstEntry entries={p.giveEntries} fallback={p.give} /></dd></div>
                  </dl>
                )}
              </li>
            ); })}
          </ul>
            </>
          )}
        </>
      )}
      <MemberProfileDialog profile={viewing} onClose={() => setViewId(null)} onRemove={m => startConfirm('remove', m)} onReinvite={m => startConfirm('reinvite', m)} />
      <ConfirmMember kind={confirm?.kind ?? null} profile={confirming} community={community} busy={busy} onCancel={() => setConfirm(null)} onConfirm={() => void runConfirm()} />
      <InviteMemberDialog open={inviting} onOpenChange={setInviting} busy={busy} onInvite={invite} />
    </div>
  );
}

/* ---------------- Matches ---------------- */
interface Suggestion { aId: string; bId: string; score: number }

function MatchRow({ m, ev, selected, onSelect, onDecide, names, onSeen }: { m: OrganizerMatch; ev: DreamEvent; selected: boolean; onSelect?: (v: boolean) => void; onDecide: (s: Match['status']) => void; names?:Record<string,string>; onSeen?:()=>void }) {
  const { state } = useStore();
  const a = names?.[m.aId] ? {name:names[m.aId]} : getPerson(state, m.aId);
  const b = names?.[m.bId] ? {name:names[m.bId]} : getPerson(state, m.bId);
  if (!a || !b) return null;
  const below = m.filled && m.score < ev.strictness;
  return (
    <li className="row-hover flex flex-col gap-3 px-4 py-4 sm:px-5 lg:flex-row lg:items-center" onClick={onSeen} data-testid={`row-match-${m.id}`} data-tour={demoMode?'guide-match-row':undefined} data-guide-match-id={demoMode?m.id:undefined} data-guide-protect={colivingDemo?'true':undefined}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        {onSelect ? (
          <Checkbox checked={selected} onCheckedChange={(v) => onSelect(v === true)} aria-label={`Select ${a.name} and ${b.name}`} className="mt-3 h-5 w-5 rounded-md border-line-strong data-[state=checked]:bg-ink data-[state=checked]:text-paper" />
        ) : (
          <span className="w-5" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="flex items-center gap-2"><Avatar name={a.name} size={28} /><span className="text-[14px] font-medium text-ink">{a.name}</span></span>
            <span className="text-ink-muted" aria-hidden>↔</span>
            <span className="flex items-center gap-2"><Avatar name={b.name} size={28} /><span className="text-[14px] font-medium text-ink">{b.name}</span></span>
          </div>
          <p className="mt-1.5 text-[13px] text-ink-muted" data-tour={demoMode?'guide-match-reason':undefined}><span className="text-ink-2">For:</span> {m.reason}<InlineDemoInfo topic="reason"/></p>
          {below && <p className="mt-1.5 inline-block rounded-full bg-paper-3 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.06em] text-ink-muted">below your strictness, added to reach 3</p>}
        </div>
      </div>
      <div className="flex items-center gap-3 pl-8 lg:pl-0">
        <span className="w-10 text-right font-mono text-[15px] tabular-nums text-ink" title="Match score" data-tour={demoMode?'guide-match-score':undefined}>{displayScore(m.score)}</span><InlineDemoInfo topic="score"/>
        {m.status === 'pending' && (
          <>
            {m.organizerStatus && <span className="badge">{m.organizerStatus}</span>}
            <button className="btn btn-ink btn-sm" onClick={() => onDecide('accepted')} data-tour={demoMode?'waiting-suggestion-accept':undefined} data-testid={`button-accept-${m.id}`}>Accept</button>
            <button className="btn btn-outline btn-sm" onClick={() => onDecide('skipped')} data-testid={`button-skip-${m.id}`}>Skip</button><InlineDemoInfo topic="review"/>
          </>
        )}
        {m.status === 'accepted' && (
          <>
            <span className="badge badge-success" data-tour={demoMode?'guide-accepted-result':undefined} data-guide-match-id={demoMode?m.id:undefined}>{m.organizerStatus ?? 'Accepted'}</span>
            <button className="btn btn-ghost btn-sm" disabled={!!m.organizerStatus} onClick={() => onDecide('archived')} data-testid={`button-archive-${m.id}`}>Archive</button>
          </>
        )}
        {(m.status === 'skipped' || m.status === 'archived') && (
          <>
            <span className="badge">{m.organizerStatus ?? (m.status === 'skipped' ? 'Skipped' : 'Archived')}</span>
            <button className="btn btn-outline btn-sm" disabled={!!m.organizerStatus} onClick={() => onDecide('pending')} data-testid={`button-restore-${m.id}`}>Restore</button>
          </>
        )}
      </div>
    </li>
  );
}

function Matches({ ev, ppl, ms:demoMatches, live }: { ev: DreamEvent; ppl: Person[]; ms: Match[]; live: ReturnType<typeof useLiveRoomMatches> }) {
  const { state, update } = useStore();
  const ms=liveEnabled?live.matches:demoMatches;
  const [matchParams, setMatchParams] = useSearchParams();
  const personFilter = matchParams.get('person');
  const { toast } = useToast();
  const [sub, setSub] = useState<'active' | 'archived'>('active');
  const [sel, setSel] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'list' | 'review'>('list');
  const [idx, setIdx] = useState(0);
  const [decisions, setDecisions] = useState<Record<number, boolean>>({});
  const inNet = ppl.filter((p) => p.status === 'network');
  const runsLeft = Math.max(0, 3 - 1 - (state.runsUsed[ev.id] ?? 0));
  const canSuggest = !liveEnabled && inNet.length >= 20 && runsLeft > 0;

  const scoped = personFilter ? ms.filter((match) => match.aId === personFilter || match.bId === personFilter) : ms;
  const pinnedOrder=useGuideRowOrder(ev.id);
  const active = scoped.filter((m) => m.status === 'accepted'||(m.status==='pending'&&(!colivingDemo||m.score>=ev.strictness))).sort((a, b) => (a.status === b.status ? b.score - a.score : a.status === 'pending' ? -1 : 1));
  if(colivingDemo&&pinnedOrder)active.sort((a,b)=>(pinnedOrder.indexOf(a.id)<0?pinnedOrder.length:pinnedOrder.indexOf(a.id))-(pinnedOrder.indexOf(b.id)<0?pinnedOrder.length:pinnedOrder.indexOf(b.id)));
  const archived = scoped.filter((m) => m.status === 'skipped' || m.status === 'archived');
  const list = sub === 'active' ? active : archived;
  const pendingIds = active.filter((m) => m.status === 'pending').map((m) => m.id);

  const suggestions: Suggestion[] = useMemo(() => {
    if (!open) return [];
    const have = new Set(ms.map((m) => [m.aId, m.bId].sort().join(':')));
    return inNet.flatMap((a,i)=>inNet.slice(i+1).filter(b=>!have.has([a.id,b.id].sort().join(':')))
      .map(b=>({aId:a.id,bId:b.id,score:relevance(a,b).score})))
      .filter(p=>p.score>0&&p.score>=ev.strictness)
      .sort((a,b)=>b.score-a.score||a.aId.localeCompare(b.aId)||a.bId.localeCompare(b.bId)).slice(0,8);
  }, [open, ev.id, ev.strictness, ms, inNet, state.runsUsed]);

  const decide = (ids: string[], status: Match['status']) => {
    if(liveEnabled){
      void live.act(ids,status==='accepted'?'accept':'skip').then(()=>{setSel(x=>x.filter(id=>!ids.includes(id)));if(status==='accepted')toast({title:'Introduction ready for both members',description:'Each member must consent before messaging. Email alerts use their opt-in preferences.'});})
        .catch(e=>toast({title:'Could not save your decision',description:e.message,variant:'destructive'}));
      return;
    }
    update((s) => ({ ...s, matchStatus: { ...s.matchStatus, ...Object.fromEntries(ids.map((id) => [id, status])) } }));
    setSel((x) => x.filter((id) => !ids.includes(id)));
  };

  const commit = (accepted: Suggestion[]) => {
    const now = Date.now();
    const created: Match[] = accepted.map((sg, i) => {
      const a = getPerson(state, sg.aId)!;
      const b = getPerson(state, sg.bId)!;
      return { id: `mx-${now}-${i}`, eventId: ev.id, aId: a.id, bId: b.id, score: Math.min(98, sg.score), reason: buildReason(a, b), status: 'accepted', createdAt: new Date(now).toISOString(), filled: sg.score < ev.strictness };
    });
    update((s) => ({ ...s, extraMatches: [...s.extraMatches, ...created], runsUsed: { ...s.runsUsed, [ev.id]: (s.runsUsed[ev.id] ?? 0) + 1 } }));
    setOpen(false);
    setMode('list');
    setIdx(0);
    setDecisions({});
    toast({ title: `${created.length} introductions sent`, description: created.length ? 'Both sides get a text with the reason.' : 'Nothing accepted this run.' });
  };

  const suggestBtn = (
    <button className="btn btn-ink" disabled={!canSuggest} onClick={() => setOpen(true)} data-testid="button-suggest-matches">Suggest matches</button>
  );
  if(liveEnabled&&!live.scope)return <EmptyState sentence={live.error||'Loading matches…'} />;
  if(liveEnabled&&live.completed<live.minimumMembers)return <EmptyState sentence={live.matchingPaused ? 'Matching is paused for this event.' : `Matching opens at ${live.minimumMembers} members. ${live.completed} so far.`} />;

  return (
    <div>
      {liveEnabled&&live.error&&<p role="alert" className="mb-4 text-[14px] text-red-800">{live.error}</p>}
      {personFilter && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-accent-soft p-4">
          <p className="text-[14px]">Matches for {getPerson(state, personFilter)?.name.split(' ')[0] ?? 'this member'}. If none exist, use Suggest matches to review a new round.</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { const next = new URLSearchParams(matchParams); next.delete('person'); setMatchParams(next); }}>Show all people</button>
        </div>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between" data-tour={demoMode?'guide-match-overview':undefined}>
        <div className="flex gap-2">
          <Chip active={sub === 'active'} onClick={() => { setSub('active'); setSel([]); }} testId="chip-matches-active">Active <span className="opacity-60">{active.length}</span></Chip>
          <Chip active={sub === 'archived'} onClick={() => { setSub('archived'); setSel([]); }} testId="chip-matches-archived">Archived <span className="opacity-60">{archived.length}</span></Chip>
        </div>
        <div className="flex items-center gap-3">
          {liveEnabled
            ? live.matchingPaused
              ? <span className="caption">Matching is paused for this event.</span>
              : live.pending > 0 && <span className="caption">Scoring {live.pending} more</span>
            : <span className="caption">{runsLeft} {runsLeft === 1 ? 'run' : 'runs'} left this week</span>}
          {inNet.length < 20 ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0} className="rounded-full focus-visible:outline-2 focus-visible:outline-accent">{suggestBtn}</span>
              </TooltipTrigger>
              <TooltipContent className="rounded-lg border-line bg-ink text-paper">Needs 20 people in the network first</TooltipContent>
            </Tooltip>
          ) : (
            suggestBtn
          )}
        </div>
      </div>

      {sub === 'active' && (pendingIds.length > 0 || (colivingDemo&&!!pinnedOrder)) && (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-paper-2 px-4 py-3">
          <Checkbox
            checked={sel.length > 0 && sel.length === pendingIds.length ? true : sel.length > 0 ? 'indeterminate' : false}
            onCheckedChange={(v) => setSel(v === true ? pendingIds : [])}
            aria-label="Select all waiting matches"
            className="h-5 w-5 rounded-md border-line-strong data-[state=checked]:bg-ink data-[state=checked]:text-paper data-[state=indeterminate]:bg-ink data-[state=indeterminate]:text-paper"
            data-testid="checkbox-select-all"
          />
          <span className="text-[14px] text-ink-2">{sel.length ? `${sel.length} selected` : `${pendingIds.length} waiting for review`}</span>
          <div className="flex-1" />
          <button className="btn btn-ink btn-sm" disabled={!sel.length} onClick={() => { const n = sel.length; decide(sel, 'accepted'); if(!liveEnabled)toast({ title: `${n} introductions sent` }); }} data-testid="button-accept-selected">Accept all selected</button>
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState className="mt-6" sentence={sub === 'active' ? 'No active matches yet. Run a round when the room fills up.' : 'Nothing archived. Skipped matches land here.'} action={sub === 'active' && canSuggest ? { label: 'Suggest matches', onClick: () => setOpen(true) } : undefined} />
      ) : (
        <ul className="card-flat mt-5 divide-y divide-line overflow-hidden">
          {list.map((m) => (
            <MatchRow key={m.id} m={m} ev={ev} names={liveEnabled?live.names:undefined} onSeen={liveEnabled?()=>{void live.act([m.id],'seen').catch(e=>toast({title:'Could not mark this match as seen',description:e.message,variant:'destructive'}));}:undefined} selected={sel.includes(m.id)} onSelect={m.status === 'pending' ? (v) => setSel((x) => (v ? [...x, m.id] : x.filter((y) => y !== m.id))) : undefined} onDecide={(s) => decide([m.id], s)} />
          ))}
        </ul>
      )}

      <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) { setMode('list'); setIdx(0); setDecisions({}); } }}>
        <DialogContent className="max-h-[90dvh] max-w-[640px] overflow-y-auto rounded-[20px] border-line bg-paper p-6 sm:p-8">
          <DialogTitle className="h3">{mode === 'list' ? <>Suggested <em>matches</em></> : <>Review {Math.min(idx + 1, suggestions.length)} of {suggestions.length}</>}</DialogTitle>
          <DialogDescription className="text-[14px] text-ink-muted">Pairs from {inNet.length} people in the network who have not met through Dream yet. Strictness is {ev.strictness}.</DialogDescription>
          {suggestions.length === 0 ? (
            <p className="text-[15px] text-ink-2">Everyone who could be paired already has been. Try again after more people join.</p>
          ) : mode === 'list' ? (
            <>
              <ul className="mt-2 divide-y divide-line rounded-2xl border border-line">
                {suggestions.map((sg, i) => {
                  const a = getPerson(state, sg.aId)!;
                  const b = getPerson(state, sg.bId)!;
                  return (
                    <li key={i} className="flex items-start gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-medium text-ink">{a.name} ↔ {b.name}</p>
                        <p className="text-[13px] text-ink-muted">For: {buildReason(a, b)}</p>
                        {sg.score < ev.strictness && <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.06em] text-ink-muted">below your strictness, added to reach 3</p>}
                      </div>
                      <span className="font-mono text-[15px] tabular-nums text-ink">{displayScore(sg.score)}</span>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button className="btn btn-outline" onClick={() => setMode('review')} data-testid="button-review-each">Review each</button>
                <button className="btn btn-ink" onClick={() => commit(suggestions)} data-testid="button-accept-all">Accept all</button>
              </div>
            </>
          ) : idx < suggestions.length ? (
            (() => {
              const sg = suggestions[idx];
              const a = getPerson(state, sg.aId)!;
              const b = getPerson(state, sg.bId)!;
              const next = (ok: boolean) => { setDecisions((d) => ({ ...d, [idx]: ok })); setIdx((n) => n + 1); };
              return (
                <div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[a, b].map((p) => (
                      <div key={p.id} className="card p-4">
                        <div className="flex items-center gap-2"><Avatar name={p.name} size={32} /><p className="person-name text-[18px]">{p.name}</p></div>
                        <p className="eyebrow mt-3">Dream</p>
                        <p className="mt-1 text-[14px] text-ink-2">{p.dream}</p>
                        <p className="eyebrow mt-3">Give</p>
                        <p className="mt-1 text-[14px] text-ink-2">{p.give}</p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-4 text-[14px] text-ink-2"><span className="font-medium text-ink">For:</span> {buildReason(a, b)}. Score <span className="font-mono">{displayScore(sg.score)}</span>.</p>
                  <div className="mt-5 flex justify-end gap-2">
                    <button className="btn btn-outline" onClick={() => next(false)} data-testid="button-review-skip">Skip</button>
                    <button className="btn btn-ink" onClick={() => next(true)} data-testid="button-review-accept">Accept</button>
                  </div>
                </div>
              );
            })()
          ) : (
            <div>
              <p className="text-[15px] text-ink-2">You accepted {Object.values(decisions).filter(Boolean).length} of {suggestions.length}.</p>
              <div className="mt-5 flex justify-end">
                <button className="btn btn-ink" onClick={() => commit(suggestions.filter((_, i) => decisions[i]))} data-testid="button-review-finish">Send introductions</button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ---------------- Event details ---------------- */
function SettingsDetails({ ev }: { ev: DreamEvent }) {
  const { update, state } = useStore();
  const { toast } = useToast();
  const [strict, setStrict] = useState(ev.strictness);
  const [confirm, setConfirm] = useState(false);
  const strictDirty = strict !== ev.strictness;

  const patch = (p: Partial<DreamEvent>) => update((s) => ({ ...s, eventPatches: { ...s.eventPatches, [ev.id]: { ...s.eventPatches[ev.id], ...p } } }));

  const options: { v: 50 | 60 | 75; name: string; body: string }[] = [
    { v: 50, name: 'Open', body: 'More introductions. Some will be a looser fit.' },
    { v: 60, name: 'Balanced', body: 'Most hosts start here.' },
    { v: 75, name: 'Strict', body: 'Fewer, closer matches. Good for small rooms.' },
  ];

  if(liveEnabled&&!state.capture?.ownedEventIds.includes(ev.id))return <EventDetailsSettings key={ev.id} event={ev} />;
  return (
    <div className="flex flex-col gap-6">
      <EventDetailsSettings key={ev.id} event={ev} />
      <BrandingSettings event={ev} />

      <section className="card p-6 sm:p-8">
        <h2 className="h3">Strictness<InlineDemoInfo topic="strictness"/></h2>
        <p className="mt-2 text-[14px] text-ink-muted">The lowest score a match needs before it reaches your queue. When someone would get fewer than 3 matches, we fill from just below and label it.</p>
        <div className="mt-5 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Strictness">
          {options.map((o) => (
            <button key={o.v} role="radio" aria-checked={strict === o.v} onClick={() => setStrict(o.v)} className={cn('rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent', strict === o.v ? 'border-ink bg-paper-2' : 'border-line hover:border-line-strong hover:bg-paper-2')} data-testid={`radio-strict-${o.v}`}>
              <span className="flex items-baseline justify-between">
                <span className="text-[15px] font-medium text-ink">{o.name}</span>
                <span className="font-mono text-[13px] text-ink-muted">{o.v}</span>
              </span>
              <span className="mt-1 block text-[13px] text-ink-muted">{o.body}</span>
            </button>
          ))}
        </div>
      </section>

      {strictDirty && (
        <div className="flex justify-end gap-2">
          <button className="btn btn-outline" onClick={() => setStrict(ev.strictness)} data-testid="button-discard-strictness">Discard</button>
          <button className="btn btn-ink" onClick={() => { patch({ strictness: strict }); toast({ title: 'Matching settings saved' }); }} data-testid="button-save-strictness">Save matching settings</button>
        </div>
      )}

      <section className="mt-8 border-t border-line pt-6">
        <h2 className="text-[15px] font-medium text-ink">{ev.active ? `Deactivate this ${colivingDemo?'community':'event'}` : `This ${colivingDemo?'community':'event'} is paused`}</h2>
        <p className="mt-1 text-[14px] text-ink-muted">{ev.active ? 'The join link stops working and no new matches are made. Existing conversations stay open.' : 'The join link is off. Turn it back on any time.'}</p>
        {ev.active ? (
          <button className="btn btn-outline mt-4" onClick={() => setConfirm(true)} data-testid="button-deactivate">Deactivate {colivingDemo?'community':'event'}</button>
        ) : (
          <button className="btn btn-ink mt-4" onClick={() => patch({ active: true })} data-testid="button-reactivate">Reactivate event</button>
        )}
      </section>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent className="max-w-[440px] rounded-[20px] border-line bg-paper">
          <AlertDialogTitle className="h3">Deactivate {ev.name}?</AlertDialogTitle>
          <AlertDialogDescription className="text-[15px] text-ink-muted">New {ev.attendeeLabel} cannot join and matching stops. You can turn it back on later.</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel className="btn btn-outline">Keep it running</AlertDialogCancel>
            <AlertDialogAction className="btn btn-ink" onClick={() => patch({ active: false })} data-testid="button-confirm-deactivate">Deactivate</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function EventBilling({ ev }: { ev: DreamEvent }) {
  return (
    <section className="card p-6 sm:p-8" data-testid="event-billing-panel">
      <p className="eyebrow">Billing for this event</p>
      <h3 className="h3 mt-2">{ev.name}</h3>
      <div className="mt-6 rounded-2xl border border-line bg-paper-2 p-5">
        <p className="eyebrow">Current billing status</p>
        <p className="mt-2 text-[18px] font-medium text-ink">Free pilot</p>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-muted">
          Billing is not set up for this event yet. Your pilot is free. Charges and invoices will appear here once billing is configured.
        </p>
      </div>
    </section>
  );
}

function Settings({ ev }: { ev: DreamEvent }) {
  const [params, setParams] = useSearchParams();
  const activeTab = params.get('settingsTab') === 'billing' ? 'billing' : 'details';

  const selectTab = (tab: 'details' | 'billing') => {
    const next = new URLSearchParams(params);
    if (tab === 'details') next.delete('settingsTab');
    else next.set('settingsTab', tab);
    setParams(next);
  };

  return (
    <div>
      <div role="tablist" aria-label="Event settings" className="no-scrollbar -mx-6 flex gap-1 overflow-x-auto border-b border-line px-6 lg:mx-0 lg:px-0">
        <button
          type="button"
          role="tab"
          id="event-settings-details-tab"
          aria-selected={activeTab === 'details'}
          aria-controls="event-settings-details-panel"
          onClick={() => selectTab('details')}
          className={cn('-mb-px min-h-[48px] shrink-0 border-b-2 px-4 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-accent', activeTab === 'details' ? 'border-ink font-medium text-ink' : 'border-transparent text-ink-muted hover:border-line-strong hover:text-ink')}
          data-testid="tab-event-settings-details"
        >
          Event details
        </button>
        <button
          type="button"
          role="tab"
          id="event-settings-billing-tab"
          aria-selected={activeTab === 'billing'}
          aria-controls="event-settings-billing-panel"
          onClick={() => selectTab('billing')}
          className={cn('-mb-px min-h-[48px] shrink-0 border-b-2 px-4 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-accent', activeTab === 'billing' ? 'border-ink font-medium text-ink' : 'border-transparent text-ink-muted hover:border-line-strong hover:text-ink')}
          data-testid="tab-event-settings-billing"
        >
          Billing
        </button>
      </div>
      <div
        id="event-settings-details-panel"
        role="tabpanel"
        aria-labelledby="event-settings-details-tab"
        hidden={activeTab !== 'details'}
        className="pt-8"
      >
        <SettingsDetails ev={ev} />
      </div>
      <div
        id="event-settings-billing-panel"
        role="tabpanel"
        aria-labelledby="event-settings-billing-tab"
        hidden={activeTab !== 'billing'}
        className="pt-8"
      >
        <EventBilling ev={ev} />
      </div>
    </div>
  );
}

export default function EventDetail() {
  const { id, section: routeSection } = useParams();
  const [params, setParams] = useSearchParams();
  const { state } = useStore();
  const ev = getEvent(state, id);
  const requestedTab = params.get('tab');
  const liveWorkspace = liveEnabled && !demoMode;
  const activeSection = EVENT_WORKSPACE_SECTIONS.find((section) => section === routeSection) ?? null;
  const legacySection = eventWorkspaceSectionFromTab(requestedTab);
  const sectionToTab: Record<EventWorkspaceSection, Tab> = {
    dashboard: 'people',
    matches: 'matches',
    analytics: 'analytics',
    settings: 'settings',
  };
  const tab: Tab = liveWorkspace && activeSection
    ? sectionToTab[activeSection]
    : (['people', 'matches', 'analytics', 'settings'] as const).includes(requestedTab as Tab)
    ? requestedTab as Tab
    : 'people';
  const ppl = useMemo(() => (ev ? eventPeople(ev.id, state) : []), [ev, state]);
  const ms = ev ? getMatches(state).filter((m) => m.eventId === ev.id) : [];
  const live = useLiveRoomMatches(ev?.id ?? '', ev?.strictness ?? 60);

  if (!ev) {
    return (
      <AppShell>
        <EmptyState sentence="That event does not exist, or it was removed." action={{ label: 'Back to dashboard', to: '/org' }} />
      </AppShell>
    );
  }

  if (liveWorkspace && !activeSection) {
    return <Navigate to={eventWorkspacePath(ev.id, legacySection)} replace />;
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'people', label: 'People' },
    { id: 'matches', label: 'Matches' },
    { id: 'analytics', label: 'Analytics' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <AppShell>
      <Page>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <EventMark event={ev} size={52} />
            <div className="min-w-0">
              <p className="eyebrow">{ev.kind} · {ev.dateLabel}</p>
              <h1 className="h2 mt-2">{ev.name}</h1>
              <p className="mt-1 text-[14px] text-ink-muted">{colivingDemo?'Community team: ':'Hosted by '}{ev.host}{ev.active ? '' : ' · Paused'}</p>
            </div>
          </div>
          <EventJoinLink ev={ev} />
        </div>
        {liveWorkspace && activeSection ? (
          <section className="mt-8 flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="eyebrow">Event workspace</p>
              <h2 className="h3 mt-1">{eventWorkspaceTitle(activeSection)}</h2>
            </div>
            <p className="max-w-[520px] rounded-xl border border-line bg-paper-2 px-4 py-3 text-[13px] leading-relaxed text-ink-muted">
              You’re viewing <span className="font-medium text-ink">{ev.name}</span>. Everything on this page is for this event.
            </p>
          </section>
        ) : (
          <div role="tablist" className="no-scrollbar -mx-6 mt-8 flex gap-1 overflow-x-auto border-b border-line px-6 lg:mx-0 lg:px-0">
            {tabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setParams({ tab: t.id }, { replace: true })}
                className={cn('-mb-px min-h-[48px] shrink-0 border-b-2 px-4 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-accent', tab === t.id ? 'border-ink font-medium text-ink' : 'border-transparent text-ink-muted hover:border-line-strong hover:text-ink')}
                data-testid={`tab-event-${t.id}`}
                data-tour={demoMode?`tab-${t.id}`:undefined}
              >
                {t.label}
                {t.id === 'people' && <PeopleCount ev={ev} ppl={ppl} />}
                {t.id === 'matches' && (!liveEnabled || live.scope) && <span className="ml-1.5 opacity-60">{
                  (liveEnabled ? live.matches : ms).filter(m => colivingDemo ? m.status==='accepted'||(m.status==='pending'&&m.score>=ev.strictness) : m.status==='pending'&&(liveEnabled?!m.filled:m.score>=ev.strictness)).length
                }</span>}
              </button>
            ))}
          </div>
        )}
        <div className="mt-8">
          {tab === 'people' && <People ev={ev} ppl={ppl}
            suggested={ms.filter(m=>m.status==='accepted'||(m.status==='pending'&&m.score>=ev.strictness)).length}
            waiting={ms.filter(m=>m.status==='pending'&&m.score>=ev.strictness).length}
            matchesMade={liveEnabled ? (live.scope ? live.matchesMade : 'Not available') : ms.filter(m => m.status === 'accepted').length}
            introsAccepted={liveEnabled ? (live.scope ? live.introsAccepted : 'Not available') : ms.filter(m => colivingDemo?demoIntroductionState(state,m).unlocked:m.status === 'accepted').length} />}
          {tab === 'matches' && <Matches ev={ev} ppl={ppl} ms={ms} live={live} />}
          {tab === 'analytics' && <EventAnalytics key={ev.id} ev={ev} />}
          {tab === 'settings' && <Settings key={ev.id + JSON.stringify(state.eventPatches[ev.id] ?? {})} ev={ev} />}
        </div>
      </Page>
    </AppShell>
  );
}
