import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useStore } from '@/lib/store';
import { liveEnabled } from '@/lib/live/client';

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
  if (!liveEnabled) return <>{children}</>;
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
  const unavailable = /^\/(admin|impact)(\/|$)/.test(location.pathname) || location.pathname === '/org/billing'
    || (eventId && eventId !== 'new' && !state.capture?.ownedEventIds.includes(eventId));
  if (unavailable) return <main className="mx-auto max-w-lg px-6 py-20"><h1 className="h3">This page is not available</h1><p className="mt-3">This release supports event hosting and profile capture. Administrative demo tools, billing, and public reports are not enabled.</p><Link to="/org" className="btn btn-ink mt-6">Your dashboard</Link></main>;
  return <>
    {children}
    {(sync !== 'saved' || error) && <div className="fixed right-4 top-3 z-[100] max-w-sm rounded-xl border border-line bg-paper p-3 text-[13px] shadow-lg" role={error ? 'alert' : 'status'} data-testid="live-save-status">
      {error ? <><p>Not saved: {error}</p><button className="tlink mt-2" onClick={() => void retry().catch(() => undefined)}>Retry saving</button></> : 'Saving your changes…'}
    </div>}
  </>;
}
