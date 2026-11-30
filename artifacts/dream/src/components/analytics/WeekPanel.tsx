import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, Info, Mail } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Avatar } from '@/components/dream';
import type { AttentionItem, CommunityMetrics } from '@/lib/community-analytics';
import { demoMode, colivingDemo } from '@/lib/runtime-mode';
import { colivingDetails } from '@/data/coliving';
import './week-panel.css';

type Helper = CommunityMetrics['connectors'][number];
export interface WeekPanelProps {
  metrics: CommunityMetrics;
  showCommunities: boolean;
  handled: (id: string) => boolean;
  onMarkHandled: (id: string) => void;
  onNudge: (item: AttentionItem) => void;
  onThanks: (helper: Helper) => void;
  onStoryChange: (id: string, change: { text?: string; approved?: boolean }) => void;
}

const VISIBLE = 4;

function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="wp-info" aria-label={`About ${label}`} title={`About ${label}`}
          onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setOpen(true); }}>
          <Info size={15} aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="wp-pop" align="start" sideOffset={6} onOpenAutoFocus={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()}>
        {children}
      </PopoverContent>
    </Popover>
  );
}

function sinceMs(a: AttentionItem) {
  const s = a.since;
  const t = s ? Date.parse(s) : NaN;
  return Number.isFinite(t) ? t : Number.POSITIVE_INFINITY;
}

export function WeekPanel({ metrics: m, showCommunities, handled, onMarkHandled, onNudge, onThanks, onStoryChange }: WeekPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [storiesOpen, setStoriesOpen] = useState(false);

  const attention = useMemo(
    () => m.attention.map((a, i) => ({ a, i, t: sinceMs(a) })).sort((x, y) => x.t - y.t || x.i - y.i).map((x) => x.a),
    [m.attention],
  );
  const shown = expanded ? attention : attention.slice(0, VISIBLE);
  const helpers = m.connectors.slice(0, 5);
  const givers = m.connectors.filter((c) => c.becameGiver).slice(0, 3).map((c) => c.name);
  const approvedCount = m.stories.filter((s) => s.approved).length;

  return (
    <Dialog open={storiesOpen} onOpenChange={setStoriesOpen}>
    <section id="week-panel" className="card card-lg wp" data-testid="section-actions" data-tour="week-panel">
      <div>
        <p className="eyebrow">What to do next</p>
        <h2 className="h3 mt-2">A short list for this week</h2>
      </div>

      <div className="wp-grid">
        <div data-testid="week-attention" data-tour="week-attention">
          <div data-testid="card-attention" data-tour={demoMode ? 'guide-attention' : undefined}>
            <div className="wp-head">
              <h3>Needs attention</h3>
              <span className="wp-count">{attention.length}</span>
              <InfoTip label="Needs attention">
                Oldest first. Messages open as drafts you can copy or send yourself. Dream does not send email in this demo.
              </InfoTip>
            </div>
            {attention.length === 0 ? (
              <p className="wp-empty">Everyone is on track. Nothing needs you right now.</p>
            ) : (
              <>
                <ul className="wp-list">
                  {shown.map((a) => {
                    const findMatch = a.action === 'Find a match';
                    const unfinished = a.id.startsWith('unfinished:');
                    return (
                      <li key={a.id} className="wp-row" data-testid={`row-attention-${a.id}`} data-waiting-since={a.since}>
                        <div className="wp-who">
                          <Avatar name={a.name} seed={a.personId} size={28} />
                          <div className="min-w-0 flex-1">
                            <div className="wp-line">
                              <span className="wp-name">{a.name}</span>
                              {showCommunities && <span className="wp-tag" title={a.eventName}>{a.eventName}</span>}
                              <span className="wp-chip" data-kind={findMatch ? 'match' : 'wait'}>{unfinished ? 'Sign-up unfinished' : findMatch ? 'No match yet' : 'Waiting on a reply'}</span>
                            </div>
                            <p className="wp-reason" title={a.reason} data-tour={demoMode ? 'guide-attention-reason' : undefined} data-guide-person={demoMode ? a.name : undefined}>{a.reason}</p>
                          </div>
                        </div>
                        <div className="wp-acts">
                          {findMatch ? (
                            <Link to={`/org/events/${a.eventId}?tab=matches&person=${encodeURIComponent(a.personId)}`} className="btn btn-outline wp-btn" data-testid={`link-find-match-${a.personId}`}>Find a match</Link>
                          ) : (
                            <button type="button" className="btn btn-outline wp-btn" onClick={() => onNudge(a)} data-testid={`button-action-${a.id}`}><Mail size={13} aria-hidden />Send reminder</button>
                          )}
                          <button type="button" className="icon-btn wp-check" aria-label="Mark as handled" title="Mark as handled" onClick={() => onMarkHandled(a.id)} data-testid={`button-handled-${a.id}`}><Check size={15} aria-hidden /></button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {attention.length > VISIBLE && (
                  <button type="button" className="wp-more" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)} data-testid="button-attention-toggle">
                    {expanded ? 'Show fewer' : `Show all (${attention.length})`}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        <div className="wp-side">
          <div data-testid="week-helpers" data-tour="week-helpers">
            <div data-testid="card-connectors" data-tour={demoMode ? 'guide-contributors' : undefined}>
              <div className="wp-head">
                <h3>Top helpers</h3>
                <InfoTip label="Top helpers">
                  <p>Counted by accepted matches where this person was the one offering help.</p>
                  {givers.length > 0 && <p className="mt-2">{givers.join(', ')} received an earlier introduction and later accepted one as a giver. Outcomes are not yet confirmed.</p>}
                </InfoTip>
              </div>
              {helpers.length === 0 ? (
                <p className="wp-empty">No accepted matches yet, so no helpers to thank.</p>
              ) : (
                <ol className="wp-list">
                  {helpers.map((c, i) => {
                    const id = `thanks:${m.scope}:${c.id}`;
                    const ambassador = colivingDemo && colivingDetails(c.id)?.ambassador;
                    return (
                      <li key={c.id} className="wp-helper" data-testid={`row-helper-${c.id}`}>
                        <span className="wp-rank">{i + 1}</span>
                        <div className="min-w-0 flex-1">
                          <div className="wp-line">
                            <span className="wp-name">{c.name}</span>
                            {ambassador && <span className="badge wp-badge">House ambassador</span>}
                          </div>
                          <div className="wp-helper-meta">
                            <span className="wp-n">{c.count} accepted</span>
                            {showCommunities && <span className="wp-tag" title={c.eventName}>{c.eventName}</span>}
                          </div>
                        </div>
                        {handled(id) ? <span className="caption" style={{ color: 'var(--ink-2)' }}>Handled</span> : (
                          <button type="button" className="wp-text" onClick={() => onThanks(c)} data-testid={`button-thanks-${c.id}`}>Say thanks</button>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>

          <div className="wp-stories" data-testid="card-stories">
            <div className="wp-head">
              <h3>Stories you could share</h3>
              <InfoTip label="Stories">
                {colivingDemo ? 'Two fictional examples of approved, anonymous resident stories. Keep names and private details out of anything you share.' : 'Drafted from match records, never from private messages. Keep edits anonymous: no names, links, or private details. Only approved stories go in the report.'}
              </InfoTip>
            </div>
            {m.stories.length === 0 ? (
              <p className="w-full text-[13px] text-ink-2">No stories yet. They appear after a match leads to progress.</p>
            ) : (
              <>
                <span className="wp-n" data-testid="text-story-count">{m.stories.length} drafted, {approvedCount} approved</span>
                <DialogTrigger asChild><button type="button" className="btn btn-outline wp-btn" data-testid="button-open-stories">Review stories</button></DialogTrigger>
              </>
            )}
          </div>
        </div>
      </div>

        <DialogContent className="wp-story-dialog max-h-[85dvh] max-w-[560px] overflow-auto rounded-[20px] border-line bg-paper p-6 sm:p-8">
          <DialogTitle className="h3">Stories you could share</DialogTitle>
          <DialogDescription className="text-[14px] text-ink-2">Only approved stories go in the impact report.</DialogDescription>
          <ul>
            {m.stories.map((s) => (
              <li key={s.id} className="wp-story">
                {colivingDemo ? (
                  <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink" data-testid={`text-story-${s.id}`}>{s.text}</p>
                ) : (
                  <textarea className="field min-h-[96px] text-[15px]" maxLength={600} value={s.text} aria-label="Story text" onChange={(e) => onStoryChange(s.id, { text: e.target.value, approved: s.approved })} data-testid={`input-story-${s.id}`} />
                )}
                <label className="mt-2 flex min-h-[44px] cursor-pointer items-center gap-2 text-[14px] text-ink-2">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--ink)]" checked={s.approved} onChange={(e) => onStoryChange(s.id, { text: s.text, approved: e.target.checked })} data-testid={`toggle-story-${s.id}`} />
                  Approved for the impact report
                </label>
              </li>
            ))}
          </ul>
        </DialogContent>
    </section>
    </Dialog>
  );
}

export default WeekPanel;
