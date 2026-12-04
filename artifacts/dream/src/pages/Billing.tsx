import { Navigate } from 'react-router-dom';
import { useStore } from '@/lib/store';
import { defaultOrganizerEvent } from '@/lib/selectors';
import { demoMode } from '@/lib/runtime-mode';
import { eventWorkspacePath } from '@/lib/event-workspace-routes';

export default function Billing() {
  const { state } = useStore();
  const event = defaultOrganizerEvent(state);
  const destination = event
    ? demoMode
      ? `/org/events/${event.id}?tab=settings&settingsTab=billing`
      : `${eventWorkspacePath(event.id, 'settings')}?settingsTab=billing`
    : '/org/events/new';

  return <Navigate to={destination} replace />;
}
