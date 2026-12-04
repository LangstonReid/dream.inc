import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, CreditCard, Home, LayoutGrid, MessageCircle, Plus, Shuffle, Sparkle, User, Users, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useStore, type Role } from '@/lib/store';
import { defaultOrganizerEvent, getThreads, organizerEvents } from '@/lib/selectors';
import { organization } from '@/data/content';
import { Avatar, EventMark, Wordmark } from './dream';
import { liveEnabled, requireSupabase } from '@/lib/live/client';
import { currentAccount } from '@/lib/attendee/account';
import { demoMode, colivingDemo } from '@/lib/runtime-mode';
import { ROLE_INFO } from './demo/demo-config';
import { OrganizerEventSection } from '@/components/organizer/OrganizerEventSection';
import { eventWorkspacePath, eventWorkspaceSection } from '@/lib/event-workspace-routes';

type NavItem = { to: string; label: string; icon: LucideIcon; exact?: boolean };

const NAV: Record<Role, NavItem[]> = {
  attendee: [
    { to: '/home', label: 'Home', icon: Home },
    { to: '/matches', label: 'Matches', icon: Sparkle },
    { to: '/messages', label: 'Messages', icon: MessageCircle },
    { to: '/profile', label: 'Profile', icon: User },
  ],
  organizer: [
    { to: '/org/events/e1', label: 'Dashboard', icon: LayoutGrid },
    { to: '/org/analytics', label: 'Analytics', icon: BarChart3, exact: true },
    { to: '/org/events/new', label: colivingDemo?'New community':'New event', icon: Plus, exact: true },
    { to: '/org/billing', label: 'Billing', icon: CreditCard },
  ],
  admin: [
    { to: '/admin', label: 'Overview', icon: LayoutGrid, exact: true },
    { to: '/admin/matching', label: 'Matching desk', icon: Shuffle },
    { to: '/org', label: 'Organizers', icon: Users, exact: true },
  ],
};

const ROLE_LABEL: Record<Role, string> = demoMode
  ? { attendee: ROLE_INFO.attendee.label, organizer: ROLE_INFO.organizer.label, admin: ROLE_INFO.organizer.label }
  : { attendee: 'Attendee', organizer: 'Organizer', admin: 'Super admin' };

export function AppShell({ children, bare, hideMobileTabs }: { children: ReactNode; bare?: boolean; hideMobileTabs?: boolean }) {
  const { state, retry } = useStore();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const role = pathname.startsWith('/org') ? 'organizer' : pathname.startsWith('/admin') ? 'admin' : state.role;
  const routeEventId = pathname.match(/^\/org\/events\/([^/]+)/)?.[1];
  const visibleEvents = organizerEvents(state);
  const currentEventId = routeEventId && routeEventId !== 'new' && visibleEvents.some((event) => event.id === routeEventId)
    ? routeEventId
    : defaultOrganizerEvent(state)?.id;
  const liveOrganizer = liveEnabled && !demoMode && role === 'organizer';
  const activeEventSection = eventWorkspaceSection(pathname);
  const allItems = role === 'organizer'
    ? NAV.organizer.map((item) => item.label === 'Dashboard' ? { ...item, to: currentEventId ? `/org/events/${currentEventId}?tab=people` : '/org' } : item)
    : NAV[role];
  const globalItems = liveOrganizer
    ? allItems.filter((item) => item.label !== 'Dashboard').map((item) =>
      item.label === 'Analytics' ? { ...item, label: 'Organization analytics' } : item)
    : allItems;
  const items = liveEnabled ? [
    ...globalItems,
    ...(role === 'organizer' ? [{to:'/org/moderation',label:'Member reports',icon:MessageCircle}] : []),
  ] : globalItems;
  const unread = getThreads(state).filter((t) => t.unread).length;
  const isActive = (it: NavItem) => {
    const path = it.to.split('?')[0];
    return it.exact ? pathname === path : pathname === path || pathname.startsWith(path + '/');
  };
  const account = currentAccount(state);
  const who = liveEnabled ? `${account?.firstName ?? ''} ${account?.lastName ?? ''}`.trim() || account?.email || 'Your account' : role === 'attendee' ? state.me.name : role === 'organizer' ? organization.owner : 'Dream team';
  const sub = liveEnabled ? account?.email ?? 'Organizer' : role === 'attendee' ? 'Attendee' : role === 'organizer' ? organization.name : 'Super admin';
  const demoInfo = demoMode ? ROLE_INFO[role === 'attendee' ? 'attendee' : 'organizer'] : null;
  const shownWho = demoInfo?.persona ?? who;
  const shownSub = demoInfo ? demoInfo.personaRole : sub;
  const signOut = async () => {
    try { await retry(); await requireSupabase().auth.signOut({scope:'local'}); } catch { /* The live save banner keeps the unsaved change visible. */ }
  };

  return (
    <div className="min-h-[100dvh] bg-paper lg:pl-[240px]">
      <aside data-guide-sidebar={colivingDemo?'':undefined} className="fixed inset-y-0 left-0 z-30 hidden w-[240px] flex-col border-r border-line bg-paper-2 px-4 py-6 lg:flex">
        <div className="px-3">
          <Wordmark to={role === 'attendee' ? '/home' : role === 'organizer' ? '/org' : '/admin'} />
          <p className="eyebrow mt-3" data-testid="text-shell-role">{demoMode ? 'Viewing as ' : ''}<span className={demoMode ? 'demo-role-tag' : undefined}>{ROLE_LABEL[role]}</span></p>
        </div>
        {liveOrganizer && currentEventId && (
          <div className="mt-6 px-1">
            <OrganizerEventSection
              events={visibleEvents}
              selectedEventId={currentEventId}
              activeSection={activeEventSection}
              onEventSelect={(eventId) => navigate(eventWorkspacePath(eventId, activeEventSection ?? 'dashboard'))}
              sectionHref={eventWorkspacePath}
            />
          </div>
        )}
        {liveOrganizer && <p className="eyebrow mt-6 px-3">Organization</p>}
        <nav className={`${liveOrganizer ? 'mt-2' : 'mt-8'} flex flex-col gap-1`} aria-label={liveOrganizer ? 'Organization' : 'App'}>
          {items.map((it) => (
            <Link key={it.to} to={it.to} className="navlink" data-active={isActive(it) ? 'true' : 'false'} data-testid={`nav-${it.label.toLowerCase().replace(/\s+/g, '-')}`} data-tour={demoMode?`nav-${it.label.toLowerCase().replace(/\s+/g, '-')}`:undefined}>
              <it.icon size={17} strokeWidth={1.6} />
              <span className="flex-1">{it.label}</span>
              {it.to === '/messages' && unread > 0 && <span className="badge px-2 py-0 text-[11px]">{unread}</span>}
            </Link>
          ))}
        </nav>
        {role !== 'attendee' && !liveOrganizer && (
          <div className="mt-8">
            <p className="eyebrow px-3">{colivingDemo?'Communities':'Events'}</p>
            <div className="mt-2 flex flex-col gap-1">
              {visibleEvents.map((e) => (
                <Link key={e.id} to={`/org/events/${e.id}`} className="navlink" data-active={pathname.startsWith(`/org/events/${e.id}`) ? 'true' : 'false'}>
                  <EventMark event={e} size={22} />
                  <span className="truncate">{e.name}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
        {liveEnabled && <button className="tlink mt-6 self-start px-3 text-sm" onClick={() => void signOut()}>Sign out</button>}
        <div className="mt-auto flex items-center gap-3 rounded-2xl px-3 py-2">
          <Avatar name={shownWho} size={34} />
          <div className="min-w-0">
            <p className="truncate text-[14px] font-medium text-ink">{shownWho}</p>
            <p className="truncate text-[12px] text-ink-muted">{shownSub}</p>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-paper px-6 lg:hidden">
        <Wordmark to={role === 'attendee' ? '/home' : role === 'organizer' ? '/org' : '/admin'} className="text-[24px]" />
        {liveEnabled ? <button className="tlink text-sm" onClick={() => void signOut()}>Sign out</button> : <span className={cn('eyebrow', demoMode && 'demo-role-tag')}>{ROLE_LABEL[role]}</span>}
      </header>

      {liveOrganizer && currentEventId && (
        <div className="sticky top-14 z-20 border-b border-line bg-paper px-4 py-2 lg:hidden">
          <OrganizerEventSection
            events={visibleEvents}
            selectedEventId={currentEventId}
            activeSection={activeEventSection}
            onEventSelect={(eventId) => navigate(eventWorkspacePath(eventId, activeEventSection ?? 'dashboard'))}
            sectionHref={eventWorkspacePath}
          />
        </div>
      )}

      <main data-tour="page" className={cn(bare ? '' : 'mx-auto w-full max-w-[1120px] px-6 py-8 lg:px-12 lg:py-12', !hideMobileTabs && !bare && 'pb-32 lg:pb-12')}>{children}</main>

      {!hideMobileTabs && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper-2 lg:hidden" aria-label="Tabs" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          <div className={cn('grid h-16', items.length === 5 ? 'grid-cols-5' : items.length === 4 ? 'grid-cols-4' : 'grid-cols-3')}>
            {items.map((it) => (
              <Link key={it.to} to={it.to} className={cn('relative flex flex-col items-center justify-center gap-1 text-[11px] transition-colors hover:bg-paper-3 focus-visible:outline-2 focus-visible:outline-accent', isActive(it) ? 'text-ink font-medium' : 'text-ink-muted')} data-testid={`tab-${it.label.toLowerCase().replace(/\s+/g, '-')}`} data-tour={demoMode?`nav-${it.label.toLowerCase().replace(/\s+/g, '-')}`:undefined}>
                <it.icon size={19} strokeWidth={isActive(it) ? 2 : 1.6} />
                {it.label}
                {it.to === '/messages' && unread > 0 && <span className="absolute right-[calc(50%-18px)] top-2.5 h-2 w-2 rounded-full bg-ink" />}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
