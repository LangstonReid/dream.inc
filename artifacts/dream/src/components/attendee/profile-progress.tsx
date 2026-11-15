import { useMemo } from 'react';
import { ArrowDown, HandHeart, Sparkles } from 'lucide-react';
import { computeProgress } from '@/lib/attendee/portfolio';
import { liveEnabled } from '@/lib/live/client';
import type { LocalAccount } from '@/lib/attendee/types';

export function ProfileProgress({ account }: { account: LocalAccount }) {
  const progress = useMemo(() => computeProgress(account), [account]);
  const helpedMessage = progress.othersHelped === 0
    ? 'Your offers are ready to help. When you make a difference, log it on that match to celebrate it here.'
    : progress.othersHelped === 1
      ? 'You helped someone move a dream forward. That is worth celebrating.'
      : `You helped ${progress.othersHelped} dreams move forward. Every offer can open a new door.`;

  return (
    <section className="mt-10" aria-labelledby="h-progress" data-testid="giver-progress">
      <h2 id="h-progress" className="h3">Your giving</h2>
      <p className="mt-1 text-[14px] text-ink-muted">Small acts of help add up, across every community you&rsquo;re part of.</p>
      <div className="card-flat mt-4 overflow-hidden" data-testid="panel-giving">
        <div className="flex items-start gap-4 p-5 sm:p-6">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
            {progress.othersHelped > 0 ? <Sparkles size={20} aria-hidden /> : <HandHeart size={20} aria-hidden />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="eyebrow">Dreams you&rsquo;ve helped move forward</p>
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="display text-[40px] leading-none" data-testid="giver-helped-count">{progress.othersHelped}</span>
              <span className="text-[14px] text-ink-muted">{progress.othersHelped === 1 ? 'dream helped' : 'dreams helped'}</span>
            </p>
            <p className="mt-2 text-[13px] leading-[1.5] text-ink-2" data-testid="giver-helped-message">{helpedMessage}</p>
          </div>
        </div>
        <div className="flex flex-col gap-3 border-t border-line bg-paper-2/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="flex items-center gap-2 text-[14px] text-ink-2">
            <HandHeart size={16} className="shrink-0 text-accent" aria-hidden />
            <span><strong className="font-medium text-ink" data-testid="giver-offers-count">{progress.gives}</strong> {progress.gives === 1 ? 'way you can offer help' : 'ways you can offer help'}</span>
          </p>
          <a href="#h-gives" className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-full px-3 text-[13px] font-medium text-accent transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent sm:self-auto" data-testid="link-view-gives">
            See my offers <ArrowDown size={14} aria-hidden />
          </a>
        </div>
      </div>
      <p className="mt-2 text-[12px] text-ink-muted">{liveEnabled ? 'Your saved offers are counted here. Helped totals stay at zero until introductions and outcome tracking are enabled.' : 'Helped counts are self-reported after an introduction and saved on this device.'}</p>
    </section>
  );
}
