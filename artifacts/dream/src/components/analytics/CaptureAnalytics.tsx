import { useStore } from '@/lib/store';
import { Stat } from '@/components/dream';

export function CaptureAnalytics({ eventId }: { eventId?: string }) {
  const { state } = useStore();
  const rows = (state.capture?.records ?? []).filter(r => eventId ? r.membership.eventId === eventId : state.capture?.ownedEventIds.includes(r.membership.eventId));
  const people = new Set(rows.map(r => r.userId)).size;
  const dreams = rows.reduce((n,r) => n + r.membership.profile.dreams.length, 0);
  const gives = rows.reduce((n,r) => n + r.membership.profile.gives.length, 0);
  return <section className="flex flex-col gap-6">
    <div><h2 className="h3">{people ? `${people} ${people === 1 ? 'person has' : 'people have'} shared what matters to them.` : 'Your community starts with the first profile.'}</h2>
    <p className="mt-3 max-w-[65ch] text-[15px] text-ink-muted">These counts come from saved attendee profiles, not demo data. Share your invite link to start capturing the dreams and contributions in your community.</p></div>
    <div className="grid gap-3 sm:grid-cols-3"><Stat label="People with saved profiles" value={people} /><Stat label="Dreams shared" value={dreams} /><Stat label="Ways people can give" value={gives} /></div>
    <div className="card-flat p-5"><h3 className="font-medium">What these numbers tell you</h3><p className="mt-2 text-sm text-ink-muted">People are counted once across your events. Dreams and gives count each event profile, since people may share different goals in different communities.</p><p className="mt-3 text-sm text-ink-muted">Matching, introductions, email reminders, and outcome tracking are not enabled in this release. No outcomes are inferred or simulated.</p></div>
  </section>;
}
