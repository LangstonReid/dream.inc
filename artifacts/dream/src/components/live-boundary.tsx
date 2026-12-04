import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useStore } from '@/lib/store';
import { liveEnabled } from '@/lib/live/client';
import { demoMode } from '@/lib/runtime-mode';
import { accountServiceUnavailable } from '@/lib/live/auth-flow';
import { canManageEvent } from '@/lib/selectors';
import { isPublicMarketingPath } from '@/lib/public-marketing-routes';

export function LiveBoundary({ children }: { children: ReactNode }) {
  const { state, ready, sync, error, retry, loadInvite } = useStore();
  const location = useLocation();
  const key = location.pathname.startsWith('/i/') ? decodeURIComponent(location.pathname.split('/')[2] ?? '')
    : location.pathname === '/onboard' ? new URLSearchParams(location.search).get('e') : null;
  const [lookup, setLookup] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!liveEnabled || !ready || !key) return;
    let active = true;
    setLookupError(null);
    void loadInvite(key).catch(() => { if (active) setLookupError('We could not load this invite. Check your connection and retry.'); })
      .finally(() => { if (active) setLookup(key); });
    return () => { active = false; };
  }, [key, ready, loadInvite, attempt]);
  if (isPublicMarketingPath(location.pathname)) return <>{children}</>;
  if (!liveEnabled) {
    if(!accountServiceUnavailable(location.pathname,liveEnabled,demoMode))return <>{children}</>;
    return <main className="mx-auto max-w-lg px-6 py-20">
      <h1 className="h3">Account services are temporarily unavailable</h1>
      <p className="mt-3">This site could not connect to its account service. No account has been created and no confirmation email has been requested. Your saved onboarding answers have not been cleared.</p>
      <p className="mt-3">Please try again later or contact <a className="tlink" href="mailto:hello@dream.inc">hello@dream.inc</a>.</p>
      <Link to="/" className="btn btn-ink mt-6">Back to Dream</Link>
    </main>;
  }
  // Do not unmount an auth form when its own verification or password update
  // causes the account store to reload.
  if(location.pathname==='/auth/callback'||/^\/auth\/email\/?$/.test(location.pathname)||location.pathname==='/signin')return <>{children}</>;
  const wait = !ready || (key && lookup !== key);
  if (wait || (error && !state.capture?.userId) || lookupError) {
    return <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper p-6 text-center">
      <h1 className="h3">{error || lookupError ? 'We could not load your data' : 'Opening your community…'}</h1>
      {(error || lookupError) && <><p role="alert">{lookupError ?? error}</p><button className="btn btn-ink" onClick={() => { setLookup(null); setAttempt(a => a + 1); void retry(); }}>Retry</button></>}
    </main>;
  }
  const protectedPath = /^\/(org|home|matches|messages|profile|settings)(\/|$)/.test(location.pathname);
  if (protectedPath && !state.capture?.userId) return <Navigate to={`/signin?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  const eventId = location.pathname.match(/^\/org\/events\/([^/]+)/)?.[1];
  const unavailable = /^\/(admin|impact)(\/|$)/.test(location.pathname)
    || (eventId && eventId !== 'new' && !canManageEvent(state,eventId));
  if (unavailable) return <main className="mx-auto max-w-lg px-6 py-20"><h1 className="h3">This page is not available</h1><Link to="/org" className="btn btn-ink mt-6">Your dashboard</Link></main>;
  return <>
    {children}
    {(sync !== 'saved' || error) && <div className="fixed right-4 top-3 z-[100] max-w-sm rounded-xl border border-line bg-paper p-3 text-[13px] shadow-lg" role={error ? 'alert' : 'status'} data-testid="live-save-status">
      {error ? <><p>Not saved: {error}</p><button className="tlink mt-2" onClick={() => void retry().catch(() => undefined)}>Retry saving</button></> : 'Saving your changes…'}
    </div>}
  </>;
}
