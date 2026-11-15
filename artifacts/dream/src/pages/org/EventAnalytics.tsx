import { useMemo, useState } from 'react';
import { CommunityAnalytics } from '@/components/analytics/CommunityAnalytics';
import { useStore } from '@/lib/store';
import { computeCommunityMetrics, defaultRange, type AnalyticsRange } from '@/lib/community-analytics';
import type { DreamEvent } from '@/data/types';
import { liveEnabled } from '@/lib/live/client';
import { CaptureAnalytics } from '@/components/analytics/CaptureAnalytics';

export function EventAnalytics({ ev }: { ev: DreamEvent }) {
  const { state } = useStore();
  const [range, setRange] = useState<AnalyticsRange>(() => defaultRange(ev));
  const metrics = useMemo(() => computeCommunityMetrics(state, ev.id, range), [state, ev.id, range]);
  if (liveEnabled) return <CaptureAnalytics eventId={ev.id} />;
  return <CommunityAnalytics key={ev.id} metrics={metrics} mode="event" ev={ev} range={range} onRange={setRange} primary={ev.accent} accent={ev.brandAccentColor ?? ev.accent} brandName={ev.name} host={ev.host} />;
}
