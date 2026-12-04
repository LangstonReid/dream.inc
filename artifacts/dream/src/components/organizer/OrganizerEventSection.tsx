import { BarChart3, LayoutDashboard, Settings2, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EventMark } from '@/components/dream';
import type { DreamEvent } from '@/data/types';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export type OrganizerEventSectionKey = 'dashboard' | 'matches' | 'analytics' | 'settings';

export interface OrganizerEventSectionProps {
  events: DreamEvent[];
  selectedEventId: string;
  activeSection: OrganizerEventSectionKey | null;
  onEventSelect: (eventId: string) => void;
  sectionHref: (eventId: string, section: OrganizerEventSectionKey) => string;
}

const SECTIONS = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', Icon: LayoutDashboard },
  { id: 'matches', label: 'Matches', shortLabel: 'Matches', Icon: UsersRound },
  { id: 'analytics', label: 'Analytics', shortLabel: 'Analytics', Icon: BarChart3 },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', Icon: Settings2 },
] as const satisfies ReadonlyArray<{
  id: OrganizerEventSectionKey;
  label: string;
  shortLabel: string;
  Icon: typeof LayoutDashboard;
}>;

export function OrganizerEventSection({
  events,
  selectedEventId,
  activeSection,
  onEventSelect,
  sectionHref,
}: OrganizerEventSectionProps) {
  if (events.length === 0) return null;

  const selectedEvent = events.find((event) => event.id === selectedEventId) ?? events[0];

  return (
    <section
      aria-label="Organizer event workspace"
      className="w-full min-w-0"
      data-testid="organizer-event-section"
    >
      <div className="rounded-2xl border border-line bg-paper-2 p-2.5 sm:p-3">
        <p className="eyebrow hidden px-2 pb-2 pt-1 lg:block">Current event</p>
        <div className="flex min-w-0 items-center gap-2.5 rounded-xl bg-card-surface px-2.5 py-2 lg:bg-transparent lg:px-2 lg:py-1">
          <EventMark event={selectedEvent} size={34} />
          <div className="min-w-0 flex-1">
            <p className="eyebrow text-[10px] leading-tight lg:hidden">Current event</p>
            <p className="truncate text-sm font-medium leading-tight text-ink" title={selectedEvent.name}>
              {selectedEvent.name}
            </p>
            <p className="mt-0.5 truncate text-xs text-ink-muted">{selectedEvent.kind}</p>
          </div>
          <Select value={selectedEvent.id} onValueChange={onEventSelect} disabled={events.length < 2}>
            <SelectTrigger
              className="h-10 w-10 shrink-0 justify-center rounded-full border-line bg-paper px-0 focus-visible:ring-2 focus-visible:ring-accent lg:h-9 lg:w-auto lg:justify-between lg:rounded-md lg:px-3"
              aria-label={`Choose event. Current event: ${selectedEvent.name}`}
            >
              <span className="sr-only lg:not-sr-only lg:mr-2">Switch</span>
              <SelectValue className="sr-only lg:not-sr-only" />
            </SelectTrigger>
            <SelectContent align="end">
              {events.map((event) => (
                <SelectItem key={event.id} value={event.id} textValue={event.name}>
                  <span className="block max-w-[min(20rem,70vw)] truncate" title={event.name}>
                    {event.name}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <nav aria-label={`${selectedEvent.name} sections`} className="mt-2 grid grid-cols-4 gap-1 lg:mt-3 lg:grid-cols-1 lg:gap-1">
          {SECTIONS.map(({ id, label, shortLabel, Icon }) => {
            const isActive = activeSection === id;
            return (
              <Link
                key={id}
                to={sectionHref(selectedEvent.id, id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={label}
                title={label}
                className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10px] leading-tight transition-colors hover:bg-paper-3 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:min-h-10 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:py-2 lg:text-sm ${isActive ? 'bg-paper text-ink shadow-sm font-medium' : 'text-ink-muted'}`}
                data-active={isActive ? 'true' : 'false'}
              >
                <Icon aria-hidden="true" size={17} strokeWidth={isActive ? 2 : 1.7} className="shrink-0" />
                <span className="truncate lg:hidden">{shortLabel}</span>
                <span className="hidden truncate lg:block">{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </section>
  );
}
