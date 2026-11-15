import { useNavigate, useParams } from 'react-router-dom';
import { InviteCard } from '@/components/invite-card';
import { EmptyState, Page, eventStyle } from '@/components/dream';
import { useStore } from '@/lib/store';
import { eventPeople, getEvents } from '@/lib/selectors';

export default function Invite() {
  const { token } = useParams();
  const { state, update } = useStore();
  const nav = useNavigate();
  const event = getEvents(state).find((e) => e.token === token);

  if (!event) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-paper px-6">
        <EmptyState sentence="This invite link has expired or was mistyped." action={{ label: 'Go to dream.inc', to: '/' }} className="w-full max-w-[480px]" />
      </div>
    );
  }

  const count = eventPeople(event.id).filter((p) => p.status === 'network').length;

  return (
    <div style={eventStyle(event.accent)} className="flex min-h-[100dvh] flex-col bg-paper-2">
      <main className="flex flex-1 items-center justify-center px-5 py-12 sm:py-20">
        <Page className="w-full">
          <InviteCard
            event={event}
            action={
              event.active ? (
                <button
                  className="btn btn-accent min-w-[200px]"
                  onClick={() => {
                    update((s) => ({ ...s, inviteEventId: event.id, role: 'attendee' }));
                    nav('/onboard');
                  }}
                  data-testid="button-take-seat"
                >
                  Take my seat
                </button>
              ) : (
                <p className="text-[15px] text-ink-muted">This event is closed to new guests.</p>
              )
            }
          />
          <p className="caption mx-auto mt-8 max-w-[38ch] text-center">
            {count > 0 ? `${count} ${event.attendeeLabel} have already taken a seat. ` : ''}Two short sentences, about three minutes. Hosted on Dream.
          </p>
        </Page>
      </main>
    </div>
  );
}
