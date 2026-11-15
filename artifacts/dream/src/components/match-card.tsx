import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, MoreHorizontal, X } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useStore, toggleIn } from '@/lib/store';
import { getEvent, getMe, getPerson, otherId, threadForMatch } from '@/lib/selectors';
import { cn } from '@/lib/utils';
import type { Match } from '@/data/types';
import { Avatar } from './dream';

export function MatchPair({ a, b, size = 40 }: { a: string; b: string; size?: number }) {
  return (
    <div className="flex items-center gap-2">
      <Avatar name={a} size={size} />
      <span className="text-[14px] text-ink-muted" aria-hidden>↔</span>
      <Avatar name={b} size={size} />
    </div>
  );
}

export function useOpenThread() {
  const { state, update } = useStore();
  const nav = useNavigate();
  return (m: Match) => {
    const existing = threadForMatch(state, m.id);
    if (existing) {
      nav(`/messages/${existing.id}`);
      return;
    }
    const id = `tx-${m.id}`;
    update((s) => (s.extraThreads.some((t) => t.id === id) ? s : { ...s, extraThreads: [...s.extraThreads, { id, matchId: m.id, personId: otherId(m), unread: false, messages: [] }] }));
    nav(`/messages/${id}`);
  };
}

const REPORT_REASONS = ['This person was rude or made me uncomfortable', 'This looks like a fake or spam profile', 'They are selling something I did not ask for', 'Something else'];

export function ReportDialog({ match, open, onOpenChange }: { match: Match; open: boolean; onOpenChange: (v: boolean) => void }) {
  const { update } = useStore();
  const { toast } = useToast();
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [note, setNote] = useState('');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[460px] rounded-[20px] border-line bg-paper p-6 sm:p-8">
        <DialogTitle className="h3">Report this match</DialogTitle>
        <DialogDescription className="text-[14px] text-ink-muted">The other person will not see this. The host and our team will.</DialogDescription>
        <div className="mt-2 flex flex-col gap-2" role="radiogroup">
          {REPORT_REASONS.map((r) => (
            <button key={r} role="radio" aria-checked={reason === r} onClick={() => setReason(r)} className={cn('chip w-full justify-start', reason === r && 'border-ink')} data-active={reason === r ? 'true' : 'false'}>
              {r}
            </button>
          ))}
        </div>
        <label className="label mt-2" htmlFor="report-note">Anything we should know</label>
        <textarea id="report-note" className="field min-h-[88px]" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" data-testid="input-report-note" />
        <div className="mt-2 flex justify-end gap-2">
          <button className="btn btn-outline" onClick={() => onOpenChange(false)}>Cancel</button>
          <button
            className="btn btn-ink"
            data-testid="button-submit-report"
            onClick={() => {
              update((s) => ({ ...s, reported: [...s.reported, match.id] }));
              onOpenChange(false);
              toast({ title: 'Report sent', description: 'Thanks. We read every report within a day, and this match is off your list.' });
            }}
          >
            Send report
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MatchCard({ match, active }: { match: Match; active?: boolean }) {
  const { state, update } = useStore();
  const { toast } = useToast();
  const openThread = useOpenThread();
  const [reportOpen, setReportOpen] = useState(false);
  const me = getMe(state);
  const them = getPerson(state, otherId(match));
  const ev = getEvent(state, match.eventId);
  if (!them) return null;
  const saved = state.saved.includes(match.id);

  return (
    <article className={cn('card p-5 sm:p-6', active && 'border-ink')} data-testid={`card-match-${match.id}`}>
      <div className="flex items-start justify-between gap-3">
        <MatchPair a={me.name} b={them.name} />
        <span className="eyebrow pt-1 text-right">{ev?.name}</span>
      </div>
      <Link to={`/matches/${match.id}`} className="mt-4 block rounded-lg focus-visible:outline-2 focus-visible:outline-accent" data-testid={`link-match-${match.id}`}>
        <h3 className="person-name hover:underline hover:decoration-line-strong hover:underline-offset-4">{them.name}</h3>
        <p className="mt-1 text-[14px] text-ink-muted">{them.bio}</p>
      </Link>
      <p className="mt-4 rounded-xl bg-paper-2 px-3.5 py-2.5 text-[14px] text-ink-2">
        <span className="font-medium text-ink">For:</span> {match.reason}
      </p>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="eyebrow">Their give</dt>
          <dd className="mt-1.5 text-[15px] leading-[1.55] text-ink-2">{them.give}</dd>
        </div>
        <div>
          <dt className="eyebrow">Their dream</dt>
          <dd className="mt-1.5 text-[15px] leading-[1.55] text-ink-2">{them.dream}</dd>
        </div>
      </dl>
      <div className="mt-5 flex items-center gap-2 border-t border-line pt-4">
        <button className="btn btn-ink" onClick={() => openThread(match)} data-testid={`button-message-${match.id}`}>Message</button>
        <div className="flex-1" />
        <button
          className="icon-btn"
          data-on={saved ? 'true' : 'false'}
          aria-pressed={saved}
          aria-label={saved ? 'Remove from saved' : 'Save'}
          onClick={() => update((s) => ({ ...s, saved: toggleIn(s.saved, match.id) }))}
          data-testid={`button-save-${match.id}`}
        >
          <Bookmark size={17} fill={saved ? 'currentColor' : 'none'} />
        </button>
        <button
          className="icon-btn"
          aria-label="Pass"
          onClick={() => {
            update((s) => ({ ...s, passed: [...s.passed, match.id] }));
            toast({ title: `Passed on ${them.name.split(' ')[0]}`, description: 'They will not see this. You can undo from your profile.' });
          }}
          data-testid={`button-pass-${match.id}`}
        >
          <X size={17} />
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="icon-btn" aria-label="More" data-testid={`button-more-${match.id}`}>
              <MoreHorizontal size={17} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="rounded-xl border-line bg-paper p-1">
            <DropdownMenuItem className="min-h-[40px] rounded-lg focus:bg-paper-3 focus:text-ink" onSelect={() => setReportOpen(true)} data-testid={`menu-report-${match.id}`}>
              Report
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <ReportDialog match={match} open={reportOpen} onOpenChange={setReportOpen} />
    </article>
  );
}
