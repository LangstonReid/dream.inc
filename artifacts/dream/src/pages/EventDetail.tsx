import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Avatar, Chip, EmptyState, EventMark, LineChart, Page, Stat } from '@/components/dream';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useToast } from '@/hooks/use-toast';
import { useStore } from '@/lib/store';
import { eventPeople, getEvent, getMatches, getPerson } from '@/lib/selectors';
import { buildReason } from '@/data/matches';
import { signupSeries } from '@/data/signups';
import { mulberry32 } from '@/data/rng';
import { ACCENT_SWATCHES } from '@/data/content';
import type { DreamEvent, Match, Person, PersonStatus } from '@/data/types';
import { cn } from '@/lib/utils';
import { CopyLink, joinUrl } from './EventNew';
import { EventAnalytics } from './org/EventAnalytics';
import { DEFAULT_BULLETS, DEFAULT_GIVES_INTRO, DEFAULT_HEADLINE } from '@/lib/attendee/copy';

type Tab = 'overview' | 'people' | 'matches' | 'analytics' | 'settings';
const STATUS_LABEL: Record<PersonStatus, string> = { invited: 'Invited', onboarding: 'Onboarding', network: 'In the network' };

function StatusBadge({ s }: { s: PersonStatus }) {
  return <span className={cn('badge', s === 'network' && 'badge-success')}>{STATUS_LABEL[s]}</span>;
}

/* ---------------- Overview ---------------- */
function Overview({ ev, ppl, ms }: { ev: DreamEvent; ppl: Person[]; ms: Match[] }) {
  const series = signupSeries(ev.id);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Stat label="Invited" value={ppl.length} />
        <Stat label="In the network" value={ppl.filter((p) => p.status === 'network').length} />
        <Stat label="Matches made" value={ms.filter((m) => m.status !== 'skipped').length} />
        <Stat label="Intros accepted" value={ms.filter((m) => m.status === 'accepted').length} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-6">
          <p className="eyebrow">Sign-ups, last 14 days</p>
          <div className="mt-6">
            {ppl.length ? <LineChart data={series} /> : <p className="caption">Sign-ups appear here once guests open the link.</p>}
          </div>
        </section>
        <section className="card p-6">
          <p className="eyebrow">Join link</p>
          <p className="mt-2 text-[14px] text-ink-muted">Anyone with this link can take a seat.</p>
          <div className="mt-4">
            <CopyLink url={joinUrl(ev.token)} />
          </div>
          <Link to={`/i/${ev.token}`} className="tlink mt-4 inline-block text-[14px]">Preview the invite</Link>
        </section>
      </div>
    </div>
  );
}

/* ---------------- People ---------------- */
function People({ ev, ppl }: { ev: DreamEvent; ppl: Person[] }) {
  const [q, setQ] = useState('');
  const [st, setSt] = useState<PersonStatus | 'all'>('all');
  const list = ppl.filter((p) => (st === 'all' || p.status === st) && (q.trim() === '' || `${p.name} ${p.dream} ${p.give}`.toLowerCase().includes(q.toLowerCase())));
  if (ppl.length === 0) return <EmptyState sentence={`No ${ev.attendeeLabel} yet. Send the link and they will show up here.`} action={{ label: 'Copy the join link', onClick: () => navigator.clipboard?.writeText(joinUrl(ev.token)).catch(() => undefined) }} />;
  return (
    <div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative lg:w-[320px]">
          <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input className="field pl-10" placeholder={`Search ${ev.attendeeLabel}, Dreams, Gives`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search people" data-testid="input-search-people" />
        </div>
        <div className="no-scrollbar -mx-6 flex gap-2 overflow-x-auto px-6 lg:mx-0 lg:px-0">
          {(['all', 'network', 'onboarding', 'invited'] as const).map((s) => (
            <Chip key={s} active={st === s} onClick={() => setSt(s)} testId={`chip-status-${s}`}>
              {s === 'all' ? 'All' : STATUS_LABEL[s]}
              <span className="opacity-60 tabular-nums">{s === 'all' ? ppl.length : ppl.filter((p) => p.status === s).length}</span>
            </Chip>
          ))}
        </div>
      </div>
      {list.length === 0 ? (
        <EmptyState className="mt-6" sentence="Nobody matches that search." action={{ label: 'Clear filters', onClick: () => { setQ(''); setSt('all'); } }} />
      ) : (
        <>
          <div className="card mt-6 hidden overflow-hidden lg:block">
            <table className="w-full table-fixed text-left text-[14px]">
              <thead className="bg-paper-2">
                <tr>
                  <th className="eyebrow w-[20%] px-5 py-3 font-normal">Name</th>
                  <th className="eyebrow w-[33%] px-5 py-3 font-normal">Dream</th>
                  <th className="eyebrow w-[33%] px-5 py-3 font-normal">Give</th>
                  <th className="eyebrow w-[14%] px-5 py-3 font-normal">Status</th>
                </tr>
              </thead>
              <tbody>
                {list.map((p) => (
                  <tr key={p.id} className="row-hover border-t border-line align-top" data-testid={`row-person-${p.id}`}>
                    <td className="px-5 py-4">
                      <div className="flex items-start gap-3">
                        <Avatar name={p.name} size={32} />
                        <div className="min-w-0">
                          <p className="font-medium text-ink">{p.name}</p>
                          <p className="text-[13px] text-ink-muted">{p.bio}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-ink-2">{p.status === 'invited' ? <span className="text-ink-muted">Not written yet</span> : p.dream}</td>
                    <td className="px-5 py-4 text-ink-2">{p.status === 'invited' ? <span className="text-ink-muted">Not written yet</span> : p.give}</td>
                    <td className="px-5 py-4"><StatusBadge s={p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-6 flex flex-col gap-3 lg:hidden">
            {list.map((p) => (
              <li key={p.id} className="card p-5" data-testid={`card-person-${p.id}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={p.name} size={40} />
                    <div>
                      <p className="person-name">{p.name}</p>
                      <p className="text-[13px] text-ink-muted">{p.bio}</p>
                    </div>
                  </div>
                </div>
                <div className="mt-3"><StatusBadge s={p.status} /></div>
                {p.status !== 'invited' && (
                  <dl className="mt-4 flex flex-col gap-3 text-[14px]">
                    <div><dt className="eyebrow">Dream</dt><dd className="mt-1 text-ink-2">{p.dream}</dd></div>
                    <div><dt className="eyebrow">Give</dt><dd className="mt-1 text-ink-2">{p.give}</dd></div>
                  </dl>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/* ---------------- Matches ---------------- */
interface Suggestion { aId: string; bId: string; score: number }

function MatchRow({ m, ev, selected, onSelect, onDecide }: { m: Match; ev: DreamEvent; selected: boolean; onSelect?: (v: boolean) => void; onDecide: (s: Match['status']) => void }) {
  const { state } = useStore();
  const a = getPerson(state, m.aId);
  const b = getPerson(state, m.bId);
  if (!a || !b) return null;
  const below = m.filled && m.score < ev.strictness;
  return (
    <li className="row-hover flex flex-col gap-3 px-4 py-4 sm:px-5 lg:flex-row lg:items-center" data-testid={`row-match-${m.id}`}>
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
          <p className="mt-1.5 text-[13px] text-ink-muted"><span className="text-ink-2">For:</span> {m.reason}</p>
          {below && <p className="mt-1.5 inline-block rounded-full bg-paper-3 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.06em] text-ink-muted">below your strictness, added to reach 3</p>}
        </div>
      </div>
      <div className="flex items-center gap-3 pl-8 lg:pl-0">
        <span className="w-10 text-right font-mono text-[15px] tabular-nums text-ink" title="Match score">{m.score}</span>
        {m.status === 'pending' && (
          <>
            <button className="btn btn-ink btn-sm" onClick={() => onDecide('accepted')} data-testid={`button-accept-${m.id}`}>Accept</button>
            <button className="btn btn-outline btn-sm" onClick={() => onDecide('skipped')} data-testid={`button-skip-${m.id}`}>Skip</button>
          </>
        )}
        {m.status === 'accepted' && (
          <>
            <span className="badge badge-success">Accepted</span>
            <button className="btn btn-ghost btn-sm" onClick={() => onDecide('archived')} data-testid={`button-archive-${m.id}`}>Archive</button>
          </>
        )}
        {(m.status === 'skipped' || m.status === 'archived') && (
          <>
            <span className="badge">{m.status === 'skipped' ? 'Skipped' : 'Archived'}</span>
            <button className="btn btn-outline btn-sm" onClick={() => onDecide('pending')} data-testid={`button-restore-${m.id}`}>Restore</button>
          </>
        )}
      </div>
    </li>
  );
}

function Matches({ ev, ppl, ms }: { ev: DreamEvent; ppl: Person[]; ms: Match[] }) {
  const { state, update } = useStore();
  const { toast } = useToast();
  const [sub, setSub] = useState<'active' | 'archived'>('active');
  const [sel, setSel] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'list' | 'review'>('list');
  const [idx, setIdx] = useState(0);
  const [decisions, setDecisions] = useState<Record<number, boolean>>({});
  const inNet = ppl.filter((p) => p.status === 'network');
  const runsLeft = Math.max(0, 3 - 1 - (state.runsUsed[ev.id] ?? 0));
  const canSuggest = inNet.length >= 20 && runsLeft > 0;

  const active = ms.filter((m) => m.status === 'pending' || m.status === 'accepted').sort((a, b) => (a.status === b.status ? b.score - a.score : a.status === 'pending' ? -1 : 1));
  const archived = ms.filter((m) => m.status === 'skipped' || m.status === 'archived');
  const list = sub === 'active' ? active : archived;
  const pendingIds = active.filter((m) => m.status === 'pending').map((m) => m.id);

  const suggestions: Suggestion[] = useMemo(() => {
    if (!open) return [];
    const rand = mulberry32((state.runsUsed[ev.id] ?? 0) * 101 + ev.id.length * 7 + 3);
    const have = new Set(ms.map((m) => [m.aId, m.bId].sort().join(':')));
    const out: Suggestion[] = [];
    let guard = 0;
    while (out.length < 8 && guard < 600 && inNet.length > 1) {
      guard++;
      const a = inNet[Math.floor(rand() * inNet.length)];
      const b = inNet[Math.floor(rand() * inNet.length)];
      const k = [a.id, b.id].sort().join(':');
      if (a.id === b.id || have.has(k)) continue;
      have.add(k);
      out.push({ aId: a.id, bId: b.id, score: ev.strictness - 8 + Math.floor(rand() * (100 - ev.strictness + 6)) });
    }
    return out.sort((x, y) => y.score - x.score);
  }, [open, ev.id, ev.strictness, ms, inNet, state.runsUsed]);

  const decide = (ids: string[], status: Match['status']) => {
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

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          <Chip active={sub === 'active'} onClick={() => { setSub('active'); setSel([]); }} testId="chip-matches-active">Active <span className="opacity-60">{active.length}</span></Chip>
          <Chip active={sub === 'archived'} onClick={() => { setSub('archived'); setSel([]); }} testId="chip-matches-archived">Archived <span className="opacity-60">{archived.length}</span></Chip>
        </div>
        <div className="flex items-center gap-3">
          <span className="caption">{runsLeft} {runsLeft === 1 ? 'run' : 'runs'} left this week</span>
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

      {sub === 'active' && pendingIds.length > 0 && (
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
          <button className="btn btn-ink btn-sm" disabled={!sel.length} onClick={() => { const n = sel.length; decide(sel, 'accepted'); toast({ title: `${n} introductions sent` }); }} data-testid="button-accept-selected">Accept all selected</button>
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState className="mt-6" sentence={sub === 'active' ? 'No active matches yet. Run a round when the room fills up.' : 'Nothing archived. Skipped matches land here.'} action={sub === 'active' && canSuggest ? { label: 'Suggest matches', onClick: () => setOpen(true) } : undefined} />
      ) : (
        <ul className="card-flat mt-5 divide-y divide-line overflow-hidden">
          {list.map((m) => (
            <MatchRow key={m.id} m={m} ev={ev} selected={sel.includes(m.id)} onSelect={m.status === 'pending' ? (v) => setSel((x) => (v ? [...x, m.id] : x.filter((y) => y !== m.id))) : undefined} onDecide={(s) => decide([m.id], s)} />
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
                      <span className="font-mono text-[15px] tabular-nums text-ink">{sg.score}</span>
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
                  <p className="mt-4 text-[14px] text-ink-2"><span className="font-medium text-ink">For:</span> {buildReason(a, b)}. Score <span className="font-mono">{sg.score}</span>.</p>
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

/* ---------------- Settings ---------------- */
function Settings({ ev }: { ev: DreamEvent }) {
  const { update } = useStore();
  const { toast } = useToast();
  const [strict, setStrict] = useState(ev.strictness);
  const [logoText, setLogoText] = useState(ev.logoText);
  const [accent, setAccent] = useState(ev.accent);
  const [label, setLabel] = useState(ev.attendeeLabel);
  const [confirm, setConfirm] = useState(false);
  const [headline, setHeadline] = useState(ev.welcomeHeadline ?? '');
  const [bullets, setBullets] = useState<string[]>([0, 1, 2].map((i) => ev.welcomeBullets?.[i] ?? ''));
  const [givesIntro, setGivesIntro] = useState(ev.givesIntro ?? '');
  const copyDirty = headline !== (ev.welcomeHeadline ?? '') || givesIntro !== (ev.givesIntro ?? '') || bullets.some((b, i) => b !== (ev.welcomeBullets?.[i] ?? ''));
  const dirty = copyDirty || strict !== ev.strictness || logoText !== ev.logoText || accent !== ev.accent || label !== ev.attendeeLabel;

  const patch = (p: Partial<DreamEvent>) => update((s) => ({ ...s, eventPatches: { ...s.eventPatches, [ev.id]: { ...s.eventPatches[ev.id], ...p } } }));

  const options: { v: 50 | 60 | 75; name: string; body: string }[] = [
    { v: 50, name: 'Open', body: 'More introductions. Some will be a looser fit.' },
    { v: 60, name: 'Balanced', body: 'Most hosts start here.' },
    { v: 75, name: 'Strict', body: 'Fewer, closer matches. Good for small rooms.' },
  ];

  return (
    <div className="flex max-w-[760px] flex-col gap-4">
      <section className="card p-6 sm:p-8">
        <h2 className="h3">Strictness</h2>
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

      <section className="card p-6 sm:p-8">
        <h2 className="h3">White label</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-[auto_1fr] sm:items-start">
          <EventMark event={{ logoText, accent, logoImage: ev.logoImage }} size={64} />
          <div className="flex flex-col gap-5">
            <div>
              <label className="label" htmlFor="st-logo">Logo text</label>
              <input id="st-logo" className="field" maxLength={4} value={logoText} onChange={(e) => setLogoText(e.target.value.toUpperCase())} data-testid="input-logo-text" />
            </div>
            <div>
              <span className="label">Accent</span>
              <div className="flex flex-wrap gap-2">
                {ACCENT_SWATCHES.map((c) => (
                  <button key={c} aria-label={`Accent ${c}`} aria-pressed={accent === c} onClick={() => setAccent(c)} className={cn('h-11 w-11 rounded-full border-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink', accent === c ? 'border-ink' : 'border-transparent hover:border-line-strong')} style={{ background: c }} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="card p-6 sm:p-8">
        <h2 className="h3">What you call people</h2>
        <p className="mt-2 text-[14px] text-ink-muted">Used on the invite and in onboarding. For example: guests, founders, members.</p>
        <input className="field mt-4 max-w-[320px]" value={label} onChange={(e) => setLabel(e.target.value.toLowerCase())} aria-label="Attendee label" data-testid="input-attendee-label" />
      </section>

      <section className="card p-6 sm:p-8">
        <h2 className="h3">Welcome and gives copy</h2>
        <p className="mt-2 text-[14px] text-ink-muted">Shown to {ev.attendeeLabel} on the first screen and the gives step. Leave a field blank to use the default.</p>
        <div className="mt-5 flex flex-col gap-4">
          <div>
            <label className="label" htmlFor="st-headline">Welcome headline</label>
            <textarea id="st-headline" rows={2} className="field" value={headline} placeholder={DEFAULT_HEADLINE} onChange={(e) => setHeadline(e.target.value)} data-testid="input-welcome-headline" />
          </div>
          {bullets.map((b, i) => (
            <div key={i}>
              <label className="label" htmlFor={`st-bullet-${i}`}>Value bullet {i + 1}</label>
              <input id={`st-bullet-${i}`} className="field" value={b} placeholder={DEFAULT_BULLETS[i]} onChange={(e) => setBullets((x) => x.map((y, j) => (j === i ? e.target.value : y)))} data-testid={`input-welcome-bullet-${i}`} />
            </div>
          ))}
          <div>
            <label className="label" htmlFor="st-gives">What can you offer body copy</label>
            <textarea id="st-gives" rows={3} className="field" value={givesIntro} placeholder={DEFAULT_GIVES_INTRO} onChange={(e) => setGivesIntro(e.target.value)} data-testid="input-gives-intro" />
          </div>
        </div>
      </section>

      <div className="flex justify-end gap-2">
        <button className="btn btn-outline" disabled={!dirty} onClick={() => { setStrict(ev.strictness); setLogoText(ev.logoText); setAccent(ev.accent); setLabel(ev.attendeeLabel); setHeadline(ev.welcomeHeadline ?? ''); setBullets([0, 1, 2].map((i) => ev.welcomeBullets?.[i] ?? '')); setGivesIntro(ev.givesIntro ?? ''); }}>Discard</button>
        <button className="btn btn-ink" disabled={!dirty || !label.trim() || !logoText.trim()} onClick={() => { patch({ strictness: strict, logoText, accent, attendeeLabel: label.trim(), welcomeHeadline: headline.trim() || undefined, welcomeBullets: bullets.map((b) => b.trim()), givesIntro: givesIntro.trim() || undefined }); toast({ title: 'Settings saved' }); }} data-testid="button-save-settings">Save settings</button>
      </div>

      <section className="mt-8 border-t border-line pt-6">
        <h2 className="text-[15px] font-medium text-ink">{ev.active ? 'Deactivate this event' : 'This event is paused'}</h2>
        <p className="mt-1 text-[14px] text-ink-muted">{ev.active ? 'The join link stops working and no new matches are made. Existing conversations stay open.' : 'The join link is off. Turn it back on any time.'}</p>
        {ev.active ? (
          <button className="btn btn-outline mt-4" onClick={() => setConfirm(true)} data-testid="button-deactivate">Deactivate event</button>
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

export default function EventDetail() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { state } = useStore();
  const ev = getEvent(state, id);
  const tab = (params.get('tab') as Tab) || 'overview';
  const ppl = useMemo(() => (ev ? eventPeople(ev.id, state) : []), [ev, state]);
  const ms = ev ? getMatches(state).filter((m) => m.eventId === ev.id) : [];

  if (!ev) {
    return (
      <AppShell>
        <EmptyState sentence="That event does not exist, or it was removed." action={{ label: 'Back to dashboard', to: '/org' }} />
      </AppShell>
    );
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'people', label: 'People' },
    { id: 'matches', label: 'Matches' },
    { id: 'analytics', label: 'Analytics' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <AppShell>
      <Page>
        <div className="flex items-start gap-4">
          <EventMark event={ev} size={52} />
          <div className="min-w-0">
            <p className="eyebrow">{ev.kind} · {ev.dateLabel}</p>
            <h1 className="h2 mt-2">{ev.name}</h1>
            <p className="mt-1 text-[14px] text-ink-muted">Hosted by {ev.host}{ev.active ? '' : ' · Paused'}</p>
          </div>
        </div>
        <div role="tablist" className="no-scrollbar -mx-6 mt-8 flex gap-1 overflow-x-auto border-b border-line px-6 lg:mx-0 lg:px-0">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setParams(t.id === 'overview' ? {} : { tab: t.id }, { replace: true })}
              className={cn('-mb-px min-h-[48px] shrink-0 border-b-2 px-4 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-accent', tab === t.id ? 'border-ink font-medium text-ink' : 'border-transparent text-ink-muted hover:border-line-strong hover:text-ink')}
              data-testid={`tab-event-${t.id}`}
            >
              {t.label}
              {t.id === 'people' && <span className="ml-1.5 opacity-60">{ppl.length}</span>}
              {t.id === 'matches' && <span className="ml-1.5 opacity-60">{ms.filter((m) => m.status === 'pending').length}</span>}
            </button>
          ))}
        </div>
        <div className="mt-8">
          {tab === 'overview' && <Overview ev={ev} ppl={ppl} ms={ms} />}
          {tab === 'people' && <People ev={ev} ppl={ppl} />}
          {tab === 'matches' && <Matches ev={ev} ppl={ppl} ms={ms} />}
          {tab === 'analytics' && <EventAnalytics ev={ev} />}
          {tab === 'settings' && <Settings key={ev.id + JSON.stringify(state.eventPatches[ev.id] ?? {})} ev={ev} />}
        </div>
      </Page>
    </AppShell>
  );
}
