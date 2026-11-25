import type { ReactNode } from 'react';
import type { DreamEvent } from '@/data/types';
import { EventMark, eventStyle } from './dream';
import { colivingDemo } from '@/lib/runtime-mode';

export function InviteCard({ event, action, compact }: { event: Pick<DreamEvent, 'name' | 'host' | 'hostLine' | 'logoText' | 'logoImage' | 'iconImage' | 'eventLogoPath' | 'accent' | 'brandTheme' | 'brandAccentColor' | 'dateLabel' | 'location'>; action?: ReactNode; compact?: boolean }) {
  return (
    <div style={eventStyle(event.accent, event.brandTheme, event.brandAccentColor)} className="relative mx-auto w-full max-w-[520px]">
      <div className="card card-lg rotate-0 p-2.5" data-testid="card-invite">
        <div className="rounded-[18px] border border-line px-6 py-10 text-center sm:px-10 sm:py-14" style={{ borderColor: `color-mix(in srgb, ${event.accent} 28%, var(--line))` }}>
          <div className="flex justify-center">
            <EventMark event={event} size={compact ? 48 : 60} />
          </div>
          <p className="eyebrow mt-6">{colivingDemo?'Community team: ':''}{event.host || 'Your name'}{colivingDemo?'':' invites you to'}</p>
          <h1 className={compact ? 'h3 mt-3 text-[30px]' : 'h1 mt-3'}>{event.name || (colivingDemo?'Your community':'Your event')}</h1>
          <p className="mt-4 font-mono text-[12px] uppercase tracking-[0.08em] text-ink-muted">
            {event.dateLabel}
            {event.location ? ` · ${event.location}` : ''}
          </p>
          <div className="mx-auto my-7 h-px w-16" style={{ background: event.accent }} />
          <p className="display mx-auto max-w-[30ch] text-[21px] italic leading-[1.4] text-ink-2">"{event.hostLine || (colivingDemo?'One line from you to your residents.':'One line from you to your guests.')}"</p>
          <p className="mt-3 text-[14px] text-ink-muted">{event.host ? event.host.split(' ')[0] : 'Host'}</p>
          {action && <div className="mt-9 flex justify-center">{action}</div>}
        </div>
      </div>
    </div>
  );
}
