import { useMemo } from 'react';
import { Award, Compass, HandHeart, Users } from 'lucide-react';
import { computeProgress, nextMilestone, MILESTONES } from '@/lib/attendee/portfolio';
import type { LocalAccount } from '@/lib/attendee/types';
import { cn } from '@/lib/utils';

function Meter({ label, value, max, testId }: { label: string; value: number; max: number; testId: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} aria-valuetext={`${value} of ${max}`} className="h-2 w-full overflow-hidden rounded-full bg-paper-3" data-testid={testId}>
      <div className="h-full origin-left rounded-full bg-accent transition-transform duration-700 ease-out" style={{ transform: `scaleX(${pct / 100})` }} />
    </div>
  );
}

function Badges({ count, noun }: { count: number; noun: string }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={`${noun} milestones`}>
      {MILESTONES.map((t) => {
        const got = count >= t;
        return (
          <li key={t} className={cn('badge', got ? 'badge-soft' : 'opacity-60')} aria-label={`${t} ${noun}: ${got ? 'earned' : 'not yet'}`}>
            {got && <Award size={12} className="text-accent" />} {t}
          </li>
        );
      })}
    </ul>
  );
}

function Track({ icon: Icon, title, count, noun, sub, zero, testId }: { icon: typeof Compass; title: string; count: number; noun: string; sub: string; zero: string; testId: string }) {
  const next = nextMilestone(count);
  return (
    <section className="card-flat p-5" data-testid={testId}>
      <p className="flex items-center gap-2 eyebrow"><Icon size={14} className="text-accent" /> {title}</p>
      <p className="mt-3 flex items-baseline gap-2"><span className="display text-[44px] leading-none" data-testid={`${testId}-count`}>{count}</span><span className="text-[14px] text-ink-muted">{noun}</span></p>
      <p className="mt-1 text-[13px] text-ink-2">{sub}</p>
      <div className="mt-4">
        {next !== null ? (
          <>
            <Meter label={`${title}: ${count} of next milestone ${next}`} value={count} max={next} testId={`${testId}-meter`} />
            <p className="mt-1.5 text-[12px] text-ink-muted">{count === 0 ? zero : `${next - count} more to reach ${next}.`}</p>
          </>
        ) : (
          <p className="text-[12px] text-ink-muted">Every milestone reached.</p>
        )}
      </div>
      <Badges count={count} noun={noun} />
    </section>
  );
}

export function ProfileProgress({ account }: { account: LocalAccount }) {
  const p = useMemo(() => computeProgress(account), [account]);
  return (
    <section className="mt-10" aria-labelledby="h-progress">
      <h2 id="h-progress" className="h3">Your progress</h2>
      <p className="mt-1 text-[14px] text-ink-muted">Across every community you joined. Outcomes are self-reported from accepted matches and saved on this device only.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Track icon={Compass} title="Dreamer" count={p.dreamsAchieved} noun={p.dreamsAchieved === 1 ? 'dream achieved' : 'dreams achieved'} sub={`${p.dreamsWithMatches} of your ${p.dreams} ${p.dreams === 1 ? 'dream has' : 'dreams have'} someone suggested who could help.`} zero="Accept a match, then mark the dream achieved once it happens." testId="track-dreamer" />
        <Track icon={HandHeart} title="Giver" count={p.othersHelped} noun={p.othersHelped === 1 ? 'dream made possible' : 'dreams made possible'} sub={`Using ${p.gives} ${p.gives === 1 ? 'give' : 'gives'} you listed.`} zero="When you help someone you matched with, log it on that match." testId="track-giver" />
      </div>
      {p.dreams > 0 && (
        <div className="card-flat mt-3 p-5" data-testid="panel-dreams-matched">
          <div className="flex items-baseline justify-between gap-2"><p className="text-[14px] font-medium text-ink">Dreams with a suggested match</p><p className="font-mono text-[13px] text-ink-2">{p.dreamsWithMatches} / {p.dreams}</p></div>
          <div className="mt-2"><Meter label="Dreams with at least one suggested match" value={p.dreamsWithMatches} max={p.dreams} testId="meter-dreams-matched" /></div>
        </div>
      )}
      <p className="mt-3 flex items-center gap-2 text-[13px] text-ink-muted" data-testid="text-events-joined"><Users size={14} /> {p.events} {p.events === 1 ? 'community' : 'communities'} joined</p>
    </section>
  );
}
