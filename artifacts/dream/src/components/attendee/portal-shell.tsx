import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, MessageCircle, Settings, Sparkle, User, type LucideIcon } from 'lucide-react';
import { Avatar, EventMark, eventStyle } from '@/components/dream';
import { useStore } from '@/lib/store';
import { getEvent, getThreads } from '@/lib/selectors';
import { activeMembership, currentAccount, patchAccount } from '@/lib/attendee/account';
import { cn } from '@/lib/utils';
import type { DreamEvent } from '@/data/types';
import type { LocalAccount } from '@/lib/attendee/types';
import { DreamCheckinBanner } from './dream-checkin';
import { liveEnabled } from '@/lib/live/client';
import {useUnreadTotal} from '@/lib/live/communications';
import { colivingDemo, demoMode } from '@/lib/runtime-mode';

const TABS: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/matches', label: 'Matches', icon: Sparkle },
  { to: '/messages', label: 'Messages', icon: MessageCircle },
  { to: '/profile', label: 'My Profile', icon: User },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function usePortal() {
  const { state } = useStore();
  const account = currentAccount(state);
  const membership = activeMembership(account);
  const event = membership ? getEvent(state, membership.eventId) : undefined;
  return { account, membership, event };
}

export function EventSwitcher({ account, className }: { account: LocalAccount; className?: string }) {
  const { state, update } = useStore();
  if (account.memberships.length < 2) return null;
  return (
    <div className={className}>
      <label htmlFor="event-switch" className="sr-only">Switch event</label>
      <select
        id="event-switch"
        className="field min-h-[44px] py-2 text-[14px]"
        value={account.activeEventId}
        onChange={(e) => update((s) => patchAccount(s, account.id, (a) => ({ ...a, activeEventId: e.target.value })))}
        data-testid="select-event"
      >
        {account.memberships.map((m) => (
          <option key={m.eventId} value={m.eventId}>{getEvent(state, m.eventId)?.name ?? 'Event'}</option>
        ))}
      </select>
    </div>
  );
}

/** Joined communities. Picking one switches which profile you edit and opens My Profile; it never restarts onboarding. */
export function JoinedEvents({ account, onPicked }: { account: LocalAccount; onPicked?: () => void }) {
  const { state, update } = useStore();
  const nav = useNavigate();
  const activeId = account.memberships.some((m) => m.eventId === account.activeEventId) ? account.activeEventId : account.memberships[0]?.eventId;
  return (
    <ul className="flex flex-col gap-0.5" data-testid="list-joined-events">
      {account.memberships.map((m) => {
        const ev = getEvent(state, m.eventId);
        const on = m.eventId === activeId;
        return (
          <li key={m.eventId}>
            <button
              type="button"
              className="navlink w-full text-left"
              data-active={on ? 'true' : 'false'}
              aria-current={on ? 'true' : undefined}
              onClick={() => {
                update((s) => patchAccount(s, account.id, (a) => ({ ...a, activeEventId: m.eventId })));
                onPicked?.();
                nav('/profile');
              }}
              data-testid={`button-joined-event-${m.eventId}`}
            >
              {ev ? <EventMark event={ev} size={24} /> : <span className="h-6 w-6 shrink-0 rounded-full bg-paper-3" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px]">{ev?.name ?? 'Event you joined'}</span>
                {on && <span className="block text-[11px] font-normal text-ink-muted">Editing this profile</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function PortalShell({ event, children, bare, hideMobileTabs, inbox }: { event: DreamEvent; children: ReactNode; bare?: boolean; hideMobileTabs?: boolean; inbox?: boolean }) {
  const { state, sync } = useStore();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const account = currentAccount(state);
  const liveUnread=useUnreadTotal(liveEnabled?account?.id:undefined);
  const unread = liveEnabled?liveUnread:(account ? getThreads(state).filter((t) => account.threadIds.includes(t.id)) : getThreads(state)).filter((t) => t.unread).length;
  const active = (to: string) => pathname === to || pathname.startsWith(`${to}/`);
  const name = account ? `${account.firstName} ${account.lastName}` : 'Guest preview';
  const count = account?.memberships.length ?? 0;

  return (
    <div style={eventStyle(event.accent, event.brandTheme, event.brandAccentColor)} className={cn('min-h-[100dvh] bg-paper lg:pl-[248px]', inbox && 'messages-portal')} data-testid={inbox ? 'messages-portal-shell' : undefined}>
      <aside data-guide-sidebar={colivingDemo?'':undefined} className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-line bg-paper-2 px-4 py-6 lg:flex">
        <Link to="/profile" className="flex items-center gap-3 rounded-xl px-2 py-1 focus-visible:outline-2 focus-visible:outline-accent" data-testid="link-identity">
          <Avatar name={name} size={38} />
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-medium text-ink" data-testid="text-identity-name">{name}</span>
            <span className="block truncate text-[12px] text-ink-muted">{demoMode?'Resident view · My profile':'My profile'}</span>
          </span>
        </Link>
        <nav className="mt-6 flex flex-col gap-1" aria-label="Portal">
          {TABS.map((t) => (
            <Link key={t.to} to={t.to} className="navlink" data-active={active(t.to) ? 'true' : 'false'} aria-current={active(t.to) ? 'page' : undefined} data-testid={`nav-${t.label.toLowerCase().replace(/\s+/g, '-')}`} data-tour={demoMode?`nav-${t.label.toLowerCase().replace(/\s+/g, '-')}`:undefined}>
              <t.icon size={17} strokeWidth={1.6} className={active(t.to) ? 'text-accent' : undefined} />
              <span className="flex-1">{t.label}</span>
              {t.to === '/messages' && unread > 0 && <span className="rounded-full bg-accent px-2 text-[11px] text-accent-foreground">{unread}</span>}
            </Link>
          ))}
        </nav>
        {account && count > 0 && (
          <div className="mt-auto flex min-h-0 flex-col border-t border-line pt-4">
            <p className="eyebrow px-3 pb-2">Your communities</p>
            <div className="min-h-0 overflow-y-auto">
              <JoinedEvents account={account} />
            </div>
            <p className="px-3 pt-2 text-[11px] text-ink-muted">{liveEnabled ? sync === 'saving' ? 'Saving changes…' : sync === 'error' ? 'Changes not saved. See notice.' : 'Saved to your account' : 'Saved on this device'}</p>
          </div>
        )}
      </aside>

      <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur lg:hidden">
        <div className="flex h-14 items-center gap-3 px-5">
          <Link to="/profile" className="flex min-w-0 flex-1 items-center gap-2.5" data-testid="link-identity-mobile">
            <Avatar name={name} size={30} />
            <span className="truncate text-[15px] font-medium text-ink">{name}</span>
          </Link>
          {account && count > 0 && (
            <button type="button" className="btn btn-ghost btn-sm gap-1.5 px-3" aria-expanded={open} aria-controls="mobile-events" onClick={() => setOpen((v) => !v)} data-testid="button-mobile-events">
              {count === 1 ? '1 community' : `${count} communities`} <ChevronDown size={15} className={cn('transition-transform', open && 'rotate-180')} />
            </button>
          )}
        </div>
        {account && open && (
          <div id="mobile-events" data-guide-sidebar={colivingDemo?'':undefined} className="max-h-[50dvh] overflow-y-auto border-t border-line px-3 py-2">
            <JoinedEvents account={account} onPicked={() => setOpen(false)} />
          </div>
        )}
      </header>

      <main className={cn(bare ? '' : 'mx-auto w-full max-w-[1040px] px-5 py-6 lg:px-12 lg:py-10', !hideMobileTabs && !bare && 'pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-12')}>
        {account && !bare && !liveEnabled && <DreamCheckinBanner account={account} />}
        {children}
      </main>

      {!hideMobileTabs && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper-2 lg:hidden" aria-label="Tabs" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          <div className="grid h-16 grid-cols-4">
            {TABS.map((t) => (
              <Link key={t.to} to={t.to} aria-current={active(t.to) ? 'page' : undefined} className={cn('relative flex flex-col items-center justify-center gap-1 text-[11px] transition-colors focus-visible:outline-2 focus-visible:outline-accent', active(t.to) ? 'font-medium text-accent' : 'text-ink-muted')} data-testid={`tab-${t.label.toLowerCase().replace(/\s+/g, '-')}`} data-tour={demoMode?`nav-${t.label.toLowerCase().replace(/\s+/g, '-')}`:undefined}>
                <t.icon size={20} strokeWidth={active(t.to) ? 2 : 1.6} />
                {t.label}
                {t.to === '/messages' && unread > 0 && <span className="absolute right-[calc(50%-18px)] top-2.5 h-2 w-2 rounded-full bg-accent" aria-label={`${unread} unread`} />}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}

/** Shown on portal routes when no local profile exists in this browser. */
export function NoProfile() {
  const { state } = useStore();
  const ev = getEvent(state, 'e1');
  const events = Object.values(state.attendee.accounts).length;
  return (
    <div style={ev ? eventStyle(ev.accent, ev.brandTheme, ev.brandAccentColor) : undefined} className="flex min-h-[100dvh] items-center justify-center bg-paper-2 px-6">
      <div className="card w-full max-w-[460px] p-8 text-center">
        <h1 className="h3">{liveEnabled ? 'Join your first community' : 'No profile on this device'}</h1>
        <p className="mt-3 text-[15px] text-ink-muted">
          {liveEnabled ? 'Open the invitation link your organizer shared and complete your profile. Hosting a community instead? Create your first event.' : <>Open your event link to get started. {events > 0 ? 'If you logged out, open the event link again and use the same email to sign back in.' : 'Profiles in this preview are saved in this browser only.'}</>}
        </p>
        {ev && <Link to={`/i/${ev.token}`} className="btn btn-accent mt-6 w-full">Open {ev.name}</Link>}
        {liveEnabled && <Link to="/org" className="btn btn-outline mt-6">Organizer dashboard</Link>}
      </div>
    </div>
  );
}
