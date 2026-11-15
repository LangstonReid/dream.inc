import { EventMark, eventStyle } from '@/components/dream';
import type { DreamEvent } from '@/data/types';

/** Unbranded (host-branded when possible) error page for attendee routes. */
export function AttendeeError({ title, body, event, action }: { title: string; body: string; event?: DreamEvent; action?: { label: string; onClick: () => void } }) {
  return (
    <div style={event ? eventStyle(event.accent, event.brandTheme, event.brandAccentColor) : undefined} className="flex min-h-[100dvh] items-center justify-center bg-paper-2 px-6">
      <div className="card w-full max-w-[440px] p-8 text-center" role="alert">
        {event && <div className="mb-5 flex justify-center"><EventMark event={event} size={48} /></div>}
        <h1 className="h3">{title}</h1>
        <p className="mt-3 text-[15px] text-ink-muted">{body}</p>
        {action && <button className="btn btn-accent mt-6 w-full" onClick={action.onClick}>{action.label}</button>}
      </div>
    </div>
  );
}
