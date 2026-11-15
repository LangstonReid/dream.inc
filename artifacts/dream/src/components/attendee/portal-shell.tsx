import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MessageCircle, Settings, Sparkle, User, type LucideIcon } from 'lucide-react';
import { Avatar, EventMark, eventStyle } from '@/components/dream';
import { useStore } from '@/lib/store';
import { getEvent, getThreads } from '@/lib/selectors';
import { activeMembership, currentAccount, patchAccount } from '@/lib/attendee/account';
import { cn } from '@/lib/utils';
import type { DreamEvent } from '@/data/types';
import type { LocalAccount } from '@/lib/attendee/types';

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

export function PortalShell({ event, children, bare, hideMobileTabs }: { event: DreamEvent; children: ReactNode; bare?: boolean; hideMobileTabs?: boolean }) {
  const { state } = useStore();
  const { pathname } = useLocation();
  const account = currentAccount(state);
  const unread = (account ? getThreads(state).filter((t) => account.threadIds.includes(t.id)) : getThreads(state)).filter((t) => t.unread).length;
  const active = (to: string) => pathname === to || pathname.startsWith(`${to}/`);
  const name = account ? `${account.firstName} ${account.lastName}` : 'Guest preview';

  return (
    <div style={eventStyle(event.accent)} className="min-h-[100dvh] bg-paper lg:pl-[248px]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-line bg-paper-2 px-4 py-6 lg:flex">
        <Link to="/matches" className="flex items-center gap-3 rounded-xl px-2 py-1 focus-visible:outline-2 focus-visible:outline-accent">
          <EventMark event={event} size={36} />
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-medium text-ink">{event.name}</span>
            <span className="block truncate text-[12px] text-ink-muted">{event.host}</span>
          </span>
        </Link>
        {account && <EventSwitcher account={account} className="mt-4" />}
        <nav className="mt-6 flex flex-col gap-1" aria-label="Portal">
          {TABS.map((t) => (
            <Link key={t.to} to={t.to} className="navlink" data-active={active(t.to) ? 'true' : 'false'} aria-current={active(t.to) ? 'page' : undefined} data-testid={`nav-${t.label.toLowerCase().replace(/\s+/g, '-')}`}>
              <t.icon size={17} strokeWidth={1.6} className={active(t.to) ? 'text-accent' : undefined} />
              <span className="flex-1">{t.label}</span>
              {t.to === '/messages' && unread > 0 && <span className="rounded-full bg-accent px-2 text-[11px] text-accent-foreground">{unread}</span>}
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-3 rounded-2xl px-2 py-2">
          <Avatar name={name} size={34} />
          <div className="min-w-0">
            <p className="truncate text-[14px] font-medium text-ink">{name}</p>
            <p className="truncate text-[12px] text-ink-muted">Saved on this device</p>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-paper/95 px-5 backdrop-blur lg:hidden">
        <EventMark event={event} size={28} />
        <span className="truncate text-[15px] font-medium text-ink">{event.name}</span>
      </header>

      <main className={cn(bare ? '' : 'mx-auto w-full max-w-[1040px] px-5 py-6 lg:px-12 lg:py-10', !hideMobileTabs && !bare && 'pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-12')}>{children}</main>

      {!hideMobileTabs && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper-2 lg:hidden" aria-label="Tabs" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          <div className="grid h-16 grid-cols-4">
            {TABS.map((t) => (
              <Link key={t.to} to={t.to} aria-current={active(t.to) ? 'page' : undefined} className={cn('relative flex flex-col items-center justify-center gap-1 text-[11px] transition-colors focus-visible:outline-2 focus-visible:outline-accent', active(t.to) ? 'font-medium text-accent' : 'text-ink-muted')} data-testid={`tab-${t.label.toLowerCase().replace(/\s+/g, '-')}`}>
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
    <div style={ev ? eventStyle(ev.accent) : undefined} className="flex min-h-[100dvh] items-center justify-center bg-paper-2 px-6">
      <div className="card w-full max-w-[460px] p-8 text-center">
        <h1 className="h3">No profile on this device</h1>
        <p className="mt-3 text-[15px] text-ink-muted">
          Open your event link to get started. {events > 0 ? 'If you logged out, open the event link again and use the same email to sign back in.' : 'Profiles in this preview are saved in this browser only.'}
        </p>
        {ev && <Link to={`/i/${ev.token}`} className="btn btn-accent mt-6 w-full">Open {ev.name}</Link>}
      </div>
    </div>
  );
}
