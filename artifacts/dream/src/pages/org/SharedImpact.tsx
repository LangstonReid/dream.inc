import { Link, useParams } from 'react-router-dom';
import { Wordmark } from '@/components/dream';
import { CommunityAnalytics } from '@/components/analytics/CommunityAnalytics';
import { useStore } from '@/lib/store';

export default function SharedImpact() {
  const { token } = useParams();
  const { state } = useStore();
  const share = Object.values(state.analytics?.shares ?? {}).find((s) => s.token === token);
  return (
    <div className="min-h-[100dvh] bg-paper">
      <header className="border-b border-line">
        <div className="wrap flex min-h-[64px] items-center justify-between gap-4">
          <Wordmark />
          <span className="badge" data-testid="status-readonly">Read-only local preview</span>
        </div>
      </header>
      <main className="wrap max-w-[1040px] py-10">
        {!share || !share.enabled ? (
          <div className="card card-lg mx-auto max-w-[560px] p-8 text-center" data-testid="state-unavailable">
            <h1 className="h3">This preview is not available</h1>
            <p className="mt-3 text-[15px] text-ink-muted">{share ? 'The organizer turned this link off.' : 'Preview links are saved only in the browser that created them, so this one cannot open here. Ask the organizer for the impact report PDF instead.'}</p>
            <Link to="/" className="btn btn-outline mt-6">Go to Dream</Link>
          </div>
        ) : (
          <>
            <p className="eyebrow">Impact snapshot</p>
            <h1 className="h2 mt-2">{share.snapshot.title}</h1>
            <p className="mt-2 text-[14px] text-ink-muted">Counts and themes only. No names or personal words are included.</p>
            <div className="mt-8"><CommunityAnalytics metrics={share.snapshot} mode="shared" primary={share.brand?.primary ?? '#2D2926'} accent={share.brand?.accent ?? '#8a7f72'} brandName={share.snapshot.title} host="" /></div>
          </>
        )}
      </main>
    </div>
  );
}
