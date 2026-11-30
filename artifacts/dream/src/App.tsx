import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { StoreProvider, useStore } from '@/lib/store';
import { defaultOrganizerEvent, getEvents } from '@/lib/selectors';
import { activeMembership, currentAccount } from '@/lib/attendee/account';
import { RoleSwitcher } from '@/components/role-switcher';
import Landing from '@/pages/Landing';
import Pricing from '@/pages/Pricing';
import Privacy from '@/pages/Privacy';
import Join from '@/pages/Join';
import SignIn from '@/pages/SignIn';
import Invite from '@/pages/Invite';
import Onboard from '@/pages/Onboard';
import Matches from '@/pages/Matches';
import Messages, { MessagesIndex, MessagesThread } from '@/pages/Messages';
import Profile from '@/pages/Profile';
import Settings from '@/pages/Settings';
import EventNew from '@/pages/EventNew';
import EventDetail from '@/pages/EventDetail';
import OrganizationAnalytics from '@/pages/org/OrganizationAnalytics';
import SharedImpact from '@/pages/org/SharedImpact';
import Billing from '@/pages/Billing';
import Admin from '@/pages/Admin';
import AdminMatching from '@/pages/AdminMatching';
import {CommunicationModeration} from '@/components/communication-moderation';
import NotFound from '@/pages/NotFound';
import { liveEnabled } from '@/lib/live/client';
import LiveSignIn from '@/pages/LiveSignIn';
import AuthCallback from '@/pages/AuthCallback';
import AttendeeEmailLink from '@/pages/AttendeeEmailLink';
import { LiveBoundary } from '@/components/live-boundary';
import { demoBase, demoMode, colivingDemo, DEMO_START_PATH, DEMO_ADMIN_ENABLED } from '@/lib/runtime-mode';

const demoAdminHidden = demoMode && !DEMO_ADMIN_ENABLED;

// Demo pages must never be indexed, even before React mounts the chrome.
if (demoMode && typeof document !== 'undefined') {
  const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]') ?? document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'robots' }));
  robots.content = 'noindex, nofollow';
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function AttendeeMetadata() {
  const { pathname, search } = useLocation();
  const { state } = useStore();
  const events = getEvents(state);
  const account = currentAccount(state);
  const personalPortal = /^\/(home|matches|messages|profile|settings)(?:\/|$)/.test(pathname);
  const attendee = /^\/(i\/|onboard(?:\/|$)|home(?:\/|$)|matches(?:\/|$)|messages(?:\/|$)|profile(?:\/|$)|settings(?:\/|$))/.test(pathname);
  const eventId = new URLSearchParams(search).get('e')
    ?? activeMembership(account)?.eventId
    ?? state.inviteEventId;
  const event = pathname.startsWith('/i/')
    ? events.find((e) => e.token === pathname.split('/')[2])
    : events.find((e) => e.id === eventId) ?? events[0];
  const name = personalPortal
    ? account ? `${account.firstName} ${account.lastName}`.trim() : 'Your communities'
    : event?.name ?? 'Your community';
  const section = pathname.startsWith('/messages') ? 'Messages'
    : pathname.startsWith('/matches') ? 'All your matches'
    : pathname.startsWith('/profile') ? 'My profile'
    : pathname.startsWith('/settings') ? 'Settings'
    : 'Welcome';
  useEffect(() => {
    const publicPage = pathname === '/privacy'
      ? { title:'Privacy | Dream', description:'Dream does not sell your data. Learn about private community profiles, access controls and how to request deletion.' }
      : pathname === '/join'
        ? { title:'Join your community | Dream', description:'Paste your Dream invitation link or code to join your organization’s community.' }
        : null;
    if (!attendee && !publicPage) {
      document.title = 'Dream';
      return;
    }
    document.title = publicPage?.title ?? `${section} | ${name}`;
    const original: { node: HTMLMetaElement; content: string }[] = [];
    for (const selector of ['meta[name="description"]', 'meta[property="og:title"]', 'meta[property="og:description"]']) {
      const node = document.querySelector<HTMLMetaElement>(selector);
      if (!node) continue;
      original.push({ node, content: node.content });
      node.content = publicPage
        ? selector.includes('title') ? publicPage.title : publicPage.description
        : selector.includes('title')
        ? `${section} | ${name}`
        : personalPortal
          ? 'Your opportunities, conversations, and progress across every community you joined.'
          : `Find people at ${name} who can help with your goals, and share what you can offer.`;
    }
    return () => {
      original.forEach(({ node, content }) => { node.content = content; });
    };
  }, [attendee, name, section, personalPortal, pathname]);
  return null;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}

function OrganizerHome() {
  const { state } = useStore();
  const event = defaultOrganizerEvent(state);
  return <Navigate to={event ? `/org/events/${event.id}?tab=people` : '/org/events/new'} replace />;
}

function App() {
  return (
    <StoreProvider>
      <TooltipProvider delayDuration={150}>
        <div className={demoMode?`demo-shell${colivingDemo?' coliving-demo':''}`:undefined}>
        <BrowserRouter basename={demoMode?demoBase:import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}>
          <ScrollTop />
          <AttendeeMetadata />
          <RoutedErrorBoundary>
            <LiveBoundary>
            <Routes>
              <Route path="/" element={demoMode?<Navigate to={DEMO_START_PATH} replace/>:<Landing />} />
              <Route path="/pricing" element={<Pricing />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/join" element={<Join />} />
              <Route path="/signin" element={liveEnabled ? <LiveSignIn /> : <SignIn />} />
              <Route path="/auth/callback" element={liveEnabled ? <AuthCallback /> : <Navigate to="/signin" replace />} />
              <Route path="/auth/email" element={liveEnabled ? <AttendeeEmailLink /> : <Navigate to="/signin" replace />} />
              <Route path="/i/:token" element={<Invite />} />
              <Route path="/onboard" element={<Onboard />} />
              <Route path="/home" element={<Navigate to="/matches" replace />} />
              <Route path="/matches" element={<Matches />} />
              <Route path="/matches/:id" element={<Matches />} />
              <Route path="/messages" element={<Messages />}>
                <Route index element={<MessagesIndex />} />
                <Route path=":id" element={<MessagesThread />} />
              </Route>
              <Route path="/profile" element={<Profile />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/org" element={<OrganizerHome />} />
              <Route path="/org/analytics" element={<OrganizationAnalytics />} />
              <Route path="/org/moderation" element={<CommunicationModeration />} />
              <Route path="/impact/:token" element={<SharedImpact />} />
              <Route path="/org/events" element={<Navigate to="/org" replace />} />
              <Route path="/org/events/new" element={<EventNew />} />
              <Route path="/org/events/:id" element={<EventDetail />} />
              <Route path="/org/billing" element={<Billing />} />
              <Route path="/admin" element={demoAdminHidden ? <Navigate to="/org" replace /> : <Admin />} />
              <Route path="/admin/matching" element={demoAdminHidden ? <Navigate to="/org" replace /> : <AdminMatching />} />
              {demoAdminHidden && <Route path="/admin/*" element={<Navigate to="/org" replace />} />}
              <Route path="/404" element={<NotFound />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
            </LiveBoundary>
          </RoutedErrorBoundary>
          <RoleSwitcher />
        </BrowserRouter>
        </div>
        <Toaster />
      </TooltipProvider>
    </StoreProvider>
  );
}

export default App;
