import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Check, ChevronDown, Copy, Download, Link2, Mail, Minus, RefreshCw } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useStore, type StoreState } from '@/lib/store';
import { getEvents } from '@/lib/selectors';
import { computeCommunityMetrics, emptyAnalytics, eventAnchor, type AnalyticsRange, type CommunityMetrics } from '@/lib/community-analytics';
import { anonymousSnapshot, exportImpactReport } from '@/lib/impact-report';
import type { DreamEvent } from '@/data/types';
import { demoMode, demoBase, colivingDemo } from '@/lib/runtime-mode';
import { InlineDemoInfo } from '@/components/demo/inline-info';
import { colivingDetails } from '@/data/coliving';
import { cn } from '@/lib/utils';
import { ActivityChart, Funnel, PairedBars, StatusStrip, ThemeBars } from './charts';

export type AnalyticsMode = 'event' | 'organization' | 'shared';
const RANGES: { id: AnalyticsRange; label: string }[] = [{ id: 'night', label: 'Event night' }, { id: 'month', label: 'First 30 days' }, { id: 'all', label: 'All time' }];
const WEEK = 7 * 86400000;

function patchAnalytics(update: (fn: (s: StoreState) => StoreState) => void, fn: (a: StoreState['analytics']) => StoreState['analytics']) {
  update((s) => ({ ...s, analytics: fn(s.analytics ?? emptyAnalytics()) }));
}

function Expand({ open, onToggle, label = 'See details', children, testId }: { open: boolean; onToggle: () => void; label?: string; children: ReactNode; testId: string }) {
  return (
    <div className="mt-6 border-t border-line pt-4">
      <button type="button" className="inline-flex min-h-[44px] items-center gap-2 text-[14px] font-medium text-ink hover:underline" aria-expanded={open} onClick={onToggle} data-testid={testId}>
        {open ? 'Hide details' : label}<ChevronDown size={16} className={cn('transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="mt-3 animate-in fade-in slide-in-from-top-1 duration-200">{children}</div>}
    </div>
  );
}

function QuestionCard({ n, title, takeaway, children, testId }: { n: number; title: string; takeaway: string; children: ReactNode; testId: string }) {
  return (
    <section className="card card-lg p-5 sm:p-8" data-testid={testId} data-guide-card={colivingDemo?testId:undefined}>
      <p className="eyebrow">Question {n} of 5</p>
      <h2 className="h3 mt-2 sm:text-[30px]">{title}<InlineDemoInfo topic={testId}/></h2>
      <p className="mt-3 max-w-[68ch] text-[16px] leading-relaxed text-ink-2" data-testid={`${testId}-takeaway`}>{takeaway}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

const Small = ({ children }: { children: ReactNode }) => <div className="rounded-2xl bg-paper-2 px-5 py-4 text-[15px] text-ink-2">{children}<p className="caption mt-2">Charts appear once 5 or more people have joined.</p></div>;

interface Draft { id: string; to: string; subject: string; body: string; kind: string }

export function CommunityAnalytics({ metrics, mode, ev, range, onRange, primary, accent, brandName, host }: {
  metrics: CommunityMetrics; mode: AnalyticsMode; ev?: DreamEvent; range?: AnalyticsRange; onRange?: (r: AnalyticsRange) => void;
  primary: string; accent: string; brandName: string; host: string;
}) {
  const { state, update } = useStore();
  const { toast } = useToast();
  const shared = mode === 'shared';
  const m = metrics;
  const small = m.joined < 5;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const toggle = (k: string) => setOpen((o) => ({ ...o, [k]: !o[k] }));
  const [stageKey, setStageKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [exporting, setExporting] = useState(false);
  const [compareId, setCompareId] = useState<string>('');
  const [asPercent, setAsPercent] = useState(colivingDemo);
  const prefs = state.analytics ?? emptyAnalytics();
  const share = prefs.shares[m.scope];
  const events = useMemo(() => getEvents(state), [state]);
  const handled = (id: string) => !!prefs.actions[id] && Date.now() - Date.parse(prefs.actions[id]) < WEEK;
  const markHandled = (id: string) => { patchAnalytics(update, (a) => ({ ...a, actions: { ...a.actions, [id]: new Date().toISOString() } })); toast({ title: 'Marked as handled', description: 'Hidden from this list for 7 days. No message was sent by Dream.' }); setDraft(null); };

  const shareUrl = share ? `${window.location.origin}${demoMode?`${demoBase}/`:import.meta.env.BASE_URL}impact/${share.token}` : '';
  const createShare = () => {
    const bytes = new Uint8Array(12); crypto.getRandomValues(bytes);
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    patchAnalytics(update, (a) => ({ ...a, shares: { ...a.shares, [m.scope]: { token, enabled: true, snapshot: anonymousSnapshot(m), brand: { primary, accent } } } }));
    const url = `${window.location.origin}${import.meta.env.BASE_URL}impact/${token}`;
    void copyText(url, 'Local preview link copied');
  };
  const copyText = async (text: string, title: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title, description: 'Saved only in this browser demo. Nothing was sent.' });
    } catch {
      toast({ title: 'Could not copy automatically', description: 'Select the visible text and copy it manually.' });
    }
  };
  const setShareEnabled = (enabled: boolean) => share && patchAnalytics(update, (a) => ({ ...a, shares: { ...a.shares, [m.scope]: { ...share, enabled, snapshot: enabled ? anonymousSnapshot(m) : share.snapshot } } }));
  const download = async () => {
    setExporting(true);
    try { await exportImpactReport(m, { name: brandName, host, dateLabel: ev?.dateLabel ?? m.rangeLabel, primary, accent, logo: ev?.logoImage, shareUrl: share?.enabled ? shareUrl : undefined }); toast({ title: 'Impact report downloaded' }); }
    catch { toast({ title: 'Could not create the report', description: 'Try again in a moment.' }); }
    finally { setExporting(false); }
  };

  const biggest = useMemo(() => {
    const drops = m.stages.slice(0, 4).map((s, i) => ({ from: s, to: m.stages[i + 1], count: s.count - m.stages[i + 1].count }));
    return drops.sort((a, b) => b.count - a.count)[0];
  }, [m.stages]);
  const dropPeople = biggest ? biggest.from.people.filter((p) => !biggest.to.people.some((q) => q.id === p.id)) : [];
  const stage = m.stages.find((s) => s.key === stageKey);
  const topGap = m.categories.filter((c) => c.key !== 'other').sort((a, b) => b.gap - a.gap)[0];
  const isSample = !shared && m.stages[0]?.people.some((p) => !p.id.startsWith('acct:'));

  // Comparison uses the shared metric helper; no metric definitions are duplicated here.
  const others = mode === 'event' && ev ? events.filter((e) => e.id !== ev.id) : [];
  const cmpEvent = others.find((e) => e.id === compareId) ?? others[0];
  const cmp = useMemo(() => cmpEvent && range ? computeCommunityMetrics(state, cmpEvent.id, range) : null, [state, cmpEvent, range]);
  const orgRows = useMemo(() => mode === 'organization' ? events.map((e) => ({ e, m: computeCommunityMetrics(state, e.id, 'all') })) : [], [state, events, mode]);

  const openNudge = (id: string, name: string, eventName: string, text: string, kind: string) =>
    setDraft({ id, to: name, kind, subject: kind === 'thanks' ? `Thank you from ${brandName}` : `A note from ${eventName}`, body: `Hi ${name.split(' ')[0]},\n\n${text}\n\n${host}` });

  const nudgeText = (eventName: string) => `You started sharing your dreams at ${eventName}. Finish in 2 minutes to meet people who could help.`;

  const numbers = [
    { label: 'Joined', value: m.joined, help: 'created an account' },
    { label: 'Matched', value: m.matched, help: 'have at least one match' },
    { label: 'Talking', value: m.talking, help: 'exchanged 3+ messages both ways' },
    { label: 'Got help', value: m.gotHelp, help: 'said a dream moved forward' },
    ...(mode === 'organization' ? [{ label: colivingDemo?'Communities':'Events run', value: m.eventCount, help: '' }] : []),
  ];

  const cmpRows = cmp ? ([['Joined', 'joined'], ['Shared dreams', 'shared'], ['Matched', 'matched'], ['Talking', 'talking'], ['Got help', 'gotHelp']] as const).map(([label, k]) => {
    const a = m[k], b = cmp[k];
    const percent = asPercent && (colivingDemo || k !== 'joined');
    const va = percent ? (m.joined ? Math.round((a / m.joined) * 100) : 0) : a;
    const vb = percent ? (cmp.joined ? Math.round((b / cmp.joined) * 100) : 0) : b;
    return { label, va, vb, d: va - vb, unit: percent ? '%' : '' };
  }) : [];
  const cmpTakeaway = cmp ? (() => {
    if (!m.joined || !cmp.joined) return "There isn't enough activity in both selected time windows to make a fair comparison yet.";
    const share = (x: CommunityMetrics, n: number) => x.joined ? n / x.joined : 0;
    const matchedMore = share(m, m.matched) >= share(cmp, cmp.matched);
    const talkMore = share(m, m.talking) >= share(cmp, cmp.talking);
    const matchPhrase = share(m, m.matched) === share(cmp, cmp.matched) ? 'the same share of people as' : matchedMore ? 'a higher share of people than' : 'a smaller share of people than';
    const talkPhrase = share(m, m.talking) === share(cmp, cmp.talking) ? 'The share of people talking is the same.' : `A ${talkMore ? 'larger' : 'smaller'} share of people have started talking.`;
    return `This ${colivingDemo?'community':'event'} matched ${matchPhrase} ${cmp.title}. ${talkPhrase}`;
  })() : '';

  return (
    <div className="flex flex-col gap-6" data-testid="community-analytics">
      {/* Controls */}
      {!shared && (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {mode === 'event' && onRange ? (
            <div role="radiogroup" aria-label="Time period" className="inline-flex w-full rounded-full border border-line bg-paper-2 p-1 sm:w-auto">
              {RANGES.map((r) => (
                <button key={r.id} role="radio" aria-checked={range === r.id} onClick={() => onRange(r.id)} className={cn('min-h-[40px] flex-1 rounded-full px-4 text-[13px] font-medium transition-colors sm:flex-none', range === r.id ? 'bg-ink text-paper' : 'text-ink-2 hover:bg-paper-3')} data-testid={`range-${r.id}`}>{colivingDemo&&r.id==='night'?'First day':r.label}</button>
              ))}
            </div>
          ) : <p className="eyebrow">All time · activity chart shows the last 12 months</p>}
          <div className="flex flex-wrap items-center gap-2" data-tour="impact-export"><InlineDemoInfo topic="impact report"/>
            {share?.enabled && <span className="badge badge-soft" data-testid="status-shared">Shared · Local preview</span>}
            <button className="btn btn-outline btn-sm" onClick={() => toggle('share')} aria-expanded={!!open.share} data-testid="button-copy-share"><Link2 size={15} />Copy share link</button>
            <button className="btn btn-ink btn-sm" onClick={download} disabled={exporting} data-testid="button-download-report"><Download size={15} />{exporting ? 'Preparing...' : 'Download impact report'}</button>
          </div>
        </div>
      )}
      {!shared && open.share && (
        <div className="card-flat p-5 text-[14px]" data-testid="panel-share">
          <p className="font-medium text-ink">Read-only preview, saved in this browser only</p>
          <p className="mt-1 text-ink-muted">This demo has no server, so the link opens only here. It is not public and others cannot open it. The preview shows counts and themes with no names, quotes, or action lists.</p>
          {share ? (
            <div className="mt-4 flex flex-col gap-3">
              <div className="flex min-w-0 items-center gap-2 rounded-xl bg-paper-3 px-3 py-2"><span className="min-w-0 flex-1 truncate font-mono text-[12px]" data-testid="text-share-url">{shareUrl}</span><span className="badge">{share.enabled ? 'On' : 'Off'}</span></div>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-outline btn-sm" disabled={!share.enabled} onClick={() => void copyText(shareUrl, 'Local preview link copied')} data-testid="button-copy-url"><Copy size={14} />Copy</button>
                {share.enabled && <Link className="btn btn-outline btn-sm" to={`/impact/${share.token}`} data-testid="link-open-share">Open preview</Link>}
                <button className="btn btn-outline btn-sm" onClick={createShare} data-testid="button-regenerate-share"><RefreshCw size={14} />New link (old one stops)</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setShareEnabled(!share.enabled)} data-testid="button-toggle-share">{share.enabled ? 'Turn off link' : 'Turn link back on'}</button>
              </div>
            </div>
          ) : <button className="btn btn-ink btn-sm mt-4" onClick={createShare} data-testid="button-create-share">Create local preview link</button>}
        </div>
      )}

      {/* Layer 1: summary */}
      <section className="card card-lg overflow-hidden" data-testid="card-summary" data-tour={demoMode?'guide-impact-summary':undefined}>
        <div className="h-1.5" style={{ background: primary }} />
        <div className="p-6 sm:p-10">
          <p className="eyebrow">{m.title} · {m.rangeLabel}</p>
          <p className="display mt-4 max-w-[60ch] text-[22px] leading-[1.35] sm:text-[28px]" data-testid="text-summary">{m.summary}</p>
          {m.joined === 0 && <p className="caption mt-3">Nothing was recorded in this time period. Sample people and matches carry recent dates, so older event windows can be empty; try All time.</p>}
          {m.dateEstimated && <p className="caption mt-3">The event date is estimated from when it was created, so time periods are approximate.</p>}
          <dl className={cn('mt-8 grid grid-cols-2 gap-x-6 gap-y-6 border-t border-line pt-6', mode === 'organization' ? 'md:grid-cols-5' : 'md:grid-cols-4')}>
            {numbers.map((x) => (
              <div key={x.label} data-testid={`number-${x.label.toLowerCase().replace(' ', '-')}`}>
                <dd data-stat className="display text-[44px] leading-none sm:text-[56px]">{x.value}</dd>
                <dt className="mt-2 text-[14px] font-medium text-ink">{x.label}</dt>
                <p className="text-[13px] text-ink-muted">{x.help ? `people who ${x.help}` : 'communities brought together'}</p>
              </div>
            ))}
          </dl>
          {isSample && <p className="caption mt-6">Includes sample members that ship with this demo. Names are shortened to first name and last initial.</p>}
        </div>
      </section>

      {/* Layer 2: five questions */}
      <QuestionCard n={1} title="Did people get what they came for?" takeaway={m.funnelTakeaway} testId="card-q1">
        {small ? <Small>{m.stages.slice(0, 5).map((s) => `${s.count} ${s.label.toLowerCase()}`).join(', ')}. {m.gotHelp} reported a dream moved forward.</Small>
          : <Funnel stages={m.stages} primary={primary} openKey={stageKey} onOpen={shared ? undefined : (k) => setStageKey((c) => (c === k ? null : k))} />}
        {!shared && stage && (
          <div className="mt-3 rounded-2xl bg-paper-2 p-4" data-testid="panel-stage-people">
            <p className="text-[14px] font-medium text-ink">{stage.count} {stage.count === 1 ? 'person' : 'people'} · {stage.label}</p>
            {stage.people.length ? <ul className="mt-2 flex flex-wrap gap-2">{stage.people.map((p) => <li key={p.id} className="badge">{p.name}</li>)}</ul> : <p className="caption mt-1">No one at this step yet.</p>}
          </div>
        )}
        <div className="mt-8">
          <h3 className="text-[15px] font-medium text-ink">Where dreams stand</h3>
          <p className="caption mb-3">Self-reported by members. Open means no update yet.</p>
          {small ? <p className="text-[14px] text-ink-2">{m.dreamStatus.map((item) => `${item.count} ${item.label.toLowerCase()}`).join(' · ')}</p> : <StatusStrip items={m.dreamStatus} primary={primary} />}
        </div>
        {!shared && (
          <Expand open={!!open.q1} onToggle={() => toggle('q1')} testId="button-details-q1">
            {biggest && dropPeople.length ? (
              <>
                <p className="text-[14px] text-ink-2">{dropPeople.length} {dropPeople.length === 1 ? 'person' : 'people'} reached "{biggest.from.label.toLowerCase()}" but not "{biggest.to.label.toLowerCase()}".</p>
                <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
                  {dropPeople.slice(0, 20).map((p) => {
                    const id = `unfinished:${p.eventId}:${p.id}`;
                    const evName = events.find((e) => e.id === p.eventId)?.name ?? m.title;
                    return (
                      <li key={p.id + p.eventId} className="flex items-center justify-between gap-3 px-4 py-2.5">
                        <span className="text-[14px] text-ink">{p.name}</span>
                        {biggest.from.key === 'joined' ? (handled(id) ? <span className="caption">Handled</span> : <button className="btn btn-ghost btn-sm" onClick={() => openNudge(id, p.name, evName, nudgeText(evName), 'nudge')} data-testid={`button-nudge-${p.id}`}><Mail size={14} />Send a nudge</button>) : null}
                      </li>
                    );
                  })}
                </ul>
                {dropPeople.length > 20 && <p className="caption mt-2">Showing 20 of {dropPeople.length}.</p>}
              </>
            ) : <p className="text-[14px] text-ink-muted">No one is stuck between steps right now.</p>}
          </Expand>
        )}
      </QuestionCard>

      <QuestionCard n={2} title="What does your community want, and what can it give?" takeaway={m.supplyTakeaway} testId="card-q2">
        <div data-tour={demoMode?'guide-supply-demand':undefined}>
        {m.categories.length === 0 ? <p className="text-[15px] text-ink-muted">No dreams or offers have been shared in this period.</p>
          : small ? <Small>{m.categories.slice(0, 3).map((c) => `${c.label}: ${c.wanted} wanted, ${c.offered} offered`).join('. ')}.</Small>
          : <PairedBars rows={m.categories} primary={primary} accent={accent} />}
        </div>
        {!shared && topGap && (
          <Expand open={!!open.q2} onToggle={() => toggle('q2')} testId="button-details-q2">
            <p className="mb-3 text-[14px] text-ink-2">What people wrote in <span className="font-medium">{topGap.label}</span>:</p>
            <div className="grid gap-4 md:grid-cols-2">
              {[['Wanted', m.dreams], ['Offered', m.gives]].map(([label, list]) => {
                const items = (list as CommunityMetrics['dreams']).filter((d) => colivingDemo
                  ? (label==='Wanted'?m.dreamThemes:m.giveThemes).find(t=>t.label===topGap.key)?.examples.some(x=>x.id===d.id)
                  : d.category === topGap.key);
                return (
                  <div key={label as string}>
                    <p className="eyebrow">{label as string} · {items.length}</p>
                    {items.length ? <ul className="mt-2 flex flex-col gap-2">{items.map((d) => <li key={d.id} className="rounded-xl bg-paper-2 px-3 py-2 text-[14px] text-ink-2">"{d.text}" <span className="text-[12px] text-ink-muted">{d.name}</span></li>)}</ul> : <p className="caption mt-2">No one has written one yet.</p>}
                  </div>
                );
              })}
            </div>
          </Expand>
        )}
      </QuestionCard>

      <QuestionCard n={3} title="What are people actually working toward?" takeaway={m.themeTakeaway} testId="card-q3">
        {m.dreamThemes.length === 0 ? <p className="text-[15px] text-ink-muted">Themes appear when people share their dreams.</p> : small ? (
          <Small>{m.dreamThemes.slice(0, 3).map((theme) => `${theme.label}: ${theme.count} dreams`).join('. ')}.</Small>
        ) : (
          <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
            <div data-tour="insight-wanted">{colivingDemo&&<h3 className="mb-4 text-[15px] font-medium text-ink" data-tour="guide-wanted">What residents want</h3>}<ThemeBars themes={m.dreamThemes} color={accent} limit={6} quote={!shared} /></div>
            <div data-tour="insight-offered">
              <h3 className="text-[15px] font-medium text-ink" data-tour={colivingDemo?'guide-offered':undefined}>What people can offer</h3>
              <div className="mt-4"><ThemeBars themes={m.giveThemes} color={primary} limit={5} quote={false} /></div>
            </div>
          </div>
        )}
        {!shared && m.dreamThemes.length > 0 && (
          <Expand open={!!open.q3} onToggle={() => toggle('q3')} testId="button-details-q3">
            <div className="flex flex-col gap-5">
              {m.dreamThemes.map((t) => (
                <div key={t.label}>
                  <p className="text-[14px] font-medium text-ink">{t.label} <span className="font-mono text-ink-muted">{t.count}</span></p>
                  <ul className="mt-1.5 flex flex-col gap-1">{t.examples.map((d) => <li key={d.id} className="text-[14px] text-ink-2">"{d.text}" <span className="text-[12px] text-ink-muted">{d.name}</span></li>)}</ul>
                </div>
              ))}
            </div>
          </Expand>
        )}
      </QuestionCard>

      <QuestionCard n={4} title="Is the community still active?" takeaway={m.activityTakeaway} testId="card-q4">
        {small ? <Small>{m.activity.reduce((n, r) => n + r.matches, 0)} matches and {m.activity.reduce((n, r) => n + r.messages, 0)} messages were recorded in this period.</Small>
          : !m.activity.some((row) => row.matches || row.messages || row.people) ? <p className="text-[15px] text-ink-muted">No activity has been recorded for the period shown yet.</p>
          : <ActivityChart rows={m.activity} night={m.range === 'night' && mode !== 'organization'} anchor={mode === 'organization' ? undefined : m.anchor} markers={mode === 'organization' ? events.map((event) => ({ at: new Date(eventAnchor(event).time).toISOString(), label: event.name })) : []} primary={primary} accent={accent} />}
        {!shared && (
          <Expand open={!!open.q4} onToggle={() => toggle('q4')} testId="button-details-q4">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-[14px]">
                <thead><tr className="border-b border-line">{['Period starting', 'New people', 'New matches', 'Accepted', 'Messages'].map((h) => <th key={h} className="eyebrow py-2 pr-4 font-normal">{h}</th>)}</tr></thead>
                <tbody>{m.activity.map((r) => <tr key={r.at} className="border-b border-line last:border-0"><td className="py-2 pr-4">{r.label}</td><td className="py-2 pr-4 font-mono">{r.people}</td><td className="py-2 pr-4 font-mono">{r.matches}</td><td className="py-2 pr-4 font-mono text-ink-muted">-</td><td className="py-2 pr-4 font-mono">{r.messages}</td></tr>)}</tbody>
              </table>
            </div>
            <p className="caption mt-2">Accepted shows a dash because acceptance times are not recorded, so those {m.acceptedMatches} accepted matches cannot be placed in a specific period.</p>
          </Expand>
        )}
      </QuestionCard>

      <QuestionCard n={5} title="How does this compare?" testId="card-q5"
        takeaway={colivingDemo?(mode==='organization'?`You have ${events.length} communities. Each row links to that community's own story. Residents who belong to two communities count in each row, but only once in your overall total.`:cmp?cmpTakeaway:'A comparison appears when you have a second community.'):shared ? 'Event-by-event comparisons are available in the organizer view. This private snapshot shares only the selected community totals.' : mode === 'organization' ? `You have run ${events.length} ${events.length === 1 ? 'event' : 'events'}. Each row below links to that event's own story.` : !cmp ? "Once you run a second event, you'll see how they compare here." : cmpTakeaway}>
        {mode === 'organization' && !shared ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-[14px]">
                <thead><tr className="border-b border-line">{[colivingDemo?'Community':'Event', 'Joined', 'Shared', 'Matched', 'Talking', 'Got help'].map((h) => <th key={h} className="eyebrow py-2 pr-4 font-normal">{h}</th>)}</tr></thead>
              <tbody>{orgRows.map(({ e, m: x }) => (
                <tr key={e.id} className="row-hover border-b border-line last:border-0">
                  <td className="py-3 pr-4"><Link to={`/org/events/${e.id}?tab=analytics`} className="tlink" data-testid={`link-event-analytics-${e.id}`}>{e.name}</Link></td>
                  {[x.joined, x.shared, x.matched, x.talking, x.gotHelp].map((v, i) => <td key={i} className="py-3 pr-4 font-mono tabular-nums">{v}</td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : cmp && !shared ? (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-[14px] text-ink-2">Compare to
                <select className="field min-h-[40px] w-auto py-2 text-[14px]" value={cmpEvent?.id} onChange={(e) => setCompareId(e.target.value)} data-testid="select-compare">
                  {others.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-[14px] text-ink-2"><input type="checkbox" checked={asPercent} onChange={(e) => setAsPercent(e.target.checked)} className="h-4 w-4 accent-[var(--ink)]" data-testid="toggle-percent" />Show as percent of joined</label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[440px] text-left text-[14px]">
                <thead><tr className="border-b border-line"><th className="eyebrow py-2 pr-4 font-normal" /><th className="eyebrow py-2 pr-4 font-normal">This {colivingDemo?'community':'event'}</th><th className="eyebrow py-2 pr-4 font-normal">{cmp.title}</th><th className="eyebrow py-2 font-normal">Difference</th></tr></thead>
                <tbody>{cmpRows.map((r) => (
                  <tr key={r.label} className="border-b border-line last:border-0">
                    <td className="py-3 pr-4 text-ink">{r.label}</td>
                    <td className="py-3 pr-4 font-mono">{r.va}{r.unit}</td>
                    <td className="py-3 pr-4 font-mono">{r.vb}{r.unit}</td>
                    <td className={cn('py-3 font-mono', r.d > 0 ? 'text-[var(--success)]' : 'text-ink-muted')}>
                      <span className="inline-flex items-center gap-1">{r.d > 0 ? <ArrowUp size={14} /> : r.d < 0 ? <ArrowDown size={14} /> : <Minus size={14} />}{r.d > 0 ? '+' : ''}{r.d}{r.unit || (Math.abs(r.d) === 1 ? ' person' : ' people')}</span>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <p className="caption mt-2">Both {colivingDemo?'communities':'events'} use the same time period: {m.rangeLabel.toLowerCase()}. <Link to="/org/analytics" className="tlink">See all {colivingDemo?'communities':'events'}</Link></p>
          </>
        ) : null}
      </QuestionCard>

      {/* Layer 3: action lists */}
      {!shared && (
        <section className="flex flex-col gap-6" data-testid="section-actions">
          <div className="pt-4"><p className="eyebrow">What to do next</p><h2 className="h3 mt-2">A short list for this week</h2></div>
          <div className="grid items-start gap-5 xl:grid-cols-3">
          <div className="card card-lg p-5 sm:p-8" data-testid="card-attention" data-tour={demoMode?'guide-attention':undefined}>
            <h3 className="text-[18px] font-medium text-ink">People who need attention</h3>
            <p className="caption mt-1">Messages open as drafts you can copy or send yourself. Dream does not send email in this demo.</p>
            {m.attention.length === 0 ? <p className="mt-4 text-[15px] text-ink-muted">Everyone is on track. Nothing needs you right now.</p> : (
              <ul className="mt-4 divide-y divide-line">
                {m.attention.map((a) => (
                  <li key={a.id} className="flex flex-col gap-3 py-4" data-testid={`row-attention-${a.id}`}>
                    <div className="min-w-0 flex-1"><p className="text-[15px] font-medium text-ink">{a.name} {mode === 'organization' && <span className="font-normal text-ink-muted">· {a.eventName}</span>}</p><p data-tour={demoMode?'guide-attention-reason':undefined} data-guide-person={demoMode?a.name:undefined} className="text-[14px] text-ink-muted">{a.reason}</p></div>
                    <div className="flex flex-wrap gap-2">
                      {a.action === 'Find a match' ? <Link to={`/org/events/${a.eventId}?tab=matches&person=${encodeURIComponent(a.personId)}`} className="btn btn-outline btn-sm" data-testid={`link-find-match-${a.personId}`}>Find a match</Link>
                        : <button className="btn btn-outline btn-sm" onClick={() => openNudge(a.id, a.name, a.eventName, a.text, 'nudge')} data-testid={`button-action-${a.id}`}><Mail size={14} />{a.action}</button>}
                      <button className="btn btn-ghost btn-sm" onClick={() => markHandled(a.id)} data-testid={`button-handled-${a.id}`}><Check size={14} />Mark as handled</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card card-lg p-5 sm:p-8" data-testid="card-connectors" data-tour={demoMode?'guide-contributors':undefined}>
            <h3 className="text-[18px] font-medium text-ink">People making the most introductions possible</h3>
            <p className="caption mt-1">Counted by accepted matches where this person was the one offering help.</p>
            {m.connectors.length === 0 ? <p className="mt-4 text-[15px] text-ink-muted">No accepted matches yet, so no connectors to thank.</p> : (
              <>
                <ol className="mt-4 divide-y divide-line">
                  {m.connectors.slice(0, 5).map((c, i) => {
                    const id = `thanks:${m.scope}:${c.id}`;
                    return (
                      <li key={c.id} className="flex items-center gap-4 py-3">
                        <span className="w-5 font-mono text-[13px] text-ink-muted">{i + 1}</span>
                        <div className="min-w-0 flex-1"><p className="text-[15px] text-ink">{c.name}{colivingDemo&&colivingDetails(c.id)?.ambassador&&<span className="badge ml-2">House ambassador</span>}</p><p className="text-[13px] text-ink-muted">{c.count} accepted {c.count === 1 ? 'introduction' : 'introductions'} · {c.eventName}</p></div>
                        {handled(id) ? <span className="caption">Handled</span> : <button className="btn btn-ghost btn-sm" onClick={() => openNudge(id, c.name, c.eventName, `Thank you for making time for ${c.count === 1 ? 'an introduction' : `${c.count} introductions`} through ${c.eventName}. People like you are why this community works.`, 'thanks')} data-testid={`button-thanks-${c.id}`}>Say thanks</button>}
                      </li>
                    );
                  })}
                </ol>
                {m.connectors.some((c) => c.becameGiver) && (
                  <div className="mt-5 rounded-2xl bg-paper-2 p-4">
                    <p className="text-[14px] font-medium text-ink">Received an introduction, then offered help</p>
                    <p className="mt-1 text-[14px] text-ink-2">{m.connectors.filter((c) => c.becameGiver).slice(0, 3).map((c) => c.name).join(', ')} received an earlier introduction and later accepted one as a giver. Outcomes are not yet confirmed.</p>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="card card-lg p-5 sm:p-8" data-testid="card-stories">
            <h3 className="text-[18px] font-medium text-ink">Stories you could share</h3>
            <p className="caption mt-1">{colivingDemo?'Two fictional examples of approved, anonymous resident stories. Keep names and private details out of anything you share.':'Drafted from match records, never from private messages. Keep edits anonymous: no names, links, or private details. Only approved stories go in the report.'}</p>
            {m.stories.length === 0 ? <p className="mt-4 text-[15px] text-ink-muted">No stories yet. They appear after an accepted match leads to a longer conversation or reported progress.</p> : (
              <ul className="mt-4 flex flex-col gap-4">
                {m.stories.map((s) => (
                  <li key={s.id} className="rounded-2xl border border-line p-4">
                    {colivingDemo ? <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink" data-testid={`text-story-${s.id}`}>{s.text}</p> : <textarea className="field min-h-[96px] text-[15px]" maxLength={600} value={s.text} aria-label="Story text" onChange={(e) => { const text = e.target.value; patchAnalytics(update, (a) => ({ ...a, stories: { ...a.stories, [s.id]: { text, approved: a.stories[s.id]?.approved ?? s.approved } } })); }} data-testid={`input-story-${s.id}`} />}
                    <label className="mt-3 flex cursor-pointer items-center gap-2 text-[14px] text-ink-2">
                      <input type="checkbox" className="h-4 w-4 accent-[var(--ink)]" checked={s.approved} onChange={(e) => { const approved = e.target.checked; patchAnalytics(update, (a) => ({ ...a, stories: { ...a.stories, [s.id]: { text: a.stories[s.id]?.text ?? s.text, approved } } })); }} data-testid={`toggle-story-${s.id}`} />
                      Approved for the impact report
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
          </div>
        </section>
      )}

      <Dialog open={!!draft} onOpenChange={(v) => !v && setDraft(null)}>
        <DialogContent className="max-w-[560px] rounded-[20px] border-line bg-paper p-6 sm:p-8">
          <DialogTitle className="h3">Draft for {draft?.to}</DialogTitle>
          <DialogDescription className="text-[14px] text-ink-muted">Demo only: no email is sent and sample members have no address. Copy this or open your email app, then mark it handled.</DialogDescription>
          {draft && (
            <div className="flex flex-col gap-3">
              <input className="field" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} aria-label="Subject" data-testid="input-draft-subject" />
              <textarea className="field min-h-[180px]" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} aria-label="Message" data-testid="input-draft-body" />
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button className="btn btn-outline btn-sm" onClick={() => void copyText(`${draft.subject}\n\n${draft.body}`, 'Draft copied')} data-testid="button-copy-draft"><Copy size={14} />Copy draft</button>
                <a className="btn btn-outline btn-sm" href={`mailto:?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`} data-testid="link-open-email">Open email app</a>
                <button className="btn btn-ink btn-sm" onClick={() => markHandled(draft.id)} data-testid="button-mark-handled">Mark as handled</button>
              </div>
              <p className="caption">Mark as handled hides this for 7 days and records only the time you marked it.</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
