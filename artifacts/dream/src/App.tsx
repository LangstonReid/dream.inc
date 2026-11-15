import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { StoreProvider } from '@/lib/store';
import { RoleSwitcher } from '@/components/role-switcher';
import Landing from '@/pages/Landing';
import Pricing from '@/pages/Pricing';
import SignIn from '@/pages/SignIn';
import Invite from '@/pages/Invite';
import Onboard from '@/pages/Onboard';
import Home from '@/pages/Home';
import Matches from '@/pages/Matches';
import Messages from '@/pages/Messages';
import Profile from '@/pages/Profile';
import OrgDashboard from '@/pages/OrgDashboard';
import EventNew from '@/pages/EventNew';
import EventDetail from '@/pages/EventDetail';
import Billing from '@/pages/Billing';
import Admin from '@/pages/Admin';
import AdminMatching from '@/pages/AdminMatching';
import NotFound from '@/pages/NotFound';

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <StoreProvider>
      <TooltipProvider delayDuration={150}>
        <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}>
          <ScrollTop />
          <RoutedErrorBoundary>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/pricing" element={<Pricing />} />
              <Route path="/signin" element={<SignIn />} />
              <Route path="/i/:token" element={<Invite />} />
              <Route path="/onboard" element={<Onboard />} />
              <Route path="/home" element={<Home />} />
              <Route path="/matches" element={<Matches />} />
              <Route path="/matches/:id" element={<Matches />} />
              <Route path="/messages" element={<Messages />} />
              <Route path="/messages/:id" element={<Messages />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/org" element={<OrgDashboard />} />
              <Route path="/org/events" element={<Navigate to="/org" replace />} />
              <Route path="/org/events/new" element={<EventNew />} />
              <Route path="/org/events/:id" element={<EventDetail />} />
              <Route path="/org/billing" element={<Billing />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="/admin/matching" element={<AdminMatching />} />
              <Route path="/404" element={<NotFound />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </RoutedErrorBoundary>
          <RoleSwitcher />
        </BrowserRouter>
        <Toaster />
      </TooltipProvider>
    </StoreProvider>
  );
}

export default App;
