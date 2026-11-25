import { useMemo } from 'react';
import { AppShell } from '@/components/app-shell';
import { Page } from '@/components/dream';
import { CommunityAnalytics } from '@/components/analytics/CommunityAnalytics';
import { useStore } from '@/lib/store';
import { getEvents } from '@/lib/selectors';
import { computeCommunityMetrics } from '@/lib/community-analytics';
import { organization } from '@/data/content';
import { liveEnabled } from '@/lib/live/client';
import { CaptureAnalytics } from '@/components/analytics/CaptureAnalytics';
import { colivingDemo } from '@/lib/runtime-mode';

export default function OrganizationAnalytics() {
  const { state } = useStore();
  const metrics = useMemo(() => computeCommunityMetrics(state, undefined, 'all'), [state]);
  const host = getEvents(state)[0]?.host ?? 'Your organization';
  const d = state.organizationBrandDefaults ?? {};
  const primary = d.primaryColor ?? '#2D2926';
  const accent = d.accentColor ?? primary;
  return (
    <AppShell>
      <Page>
        <p className="eyebrow">Community analytics</p>
        <h1 className="h2 mt-2">Did people find <em>real help?</em></h1>
        <p className="mt-2 max-w-[60ch] text-[15px] text-ink-muted">{colivingDemo?'The story across your communities, told in plain words. Each resident counts once, even if they belong to more than one community.':'The story across every event you have run, told in plain words. Each person counts once, even if they joined more than one event.'}</p>
        <div className="mt-8">{liveEnabled ? <CaptureAnalytics /> : <CommunityAnalytics metrics={metrics} mode="organization" primary={primary} accent={accent} brandName={organization.name} host={host} />}</div>
      </Page>
    </AppShell>
  );
}
