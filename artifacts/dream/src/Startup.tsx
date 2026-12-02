import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { BrowserRouter, useLocation } from 'react-router-dom';
import Landing from '@/pages/Landing';
import { demoMode } from '@/lib/runtime-mode';

const ProductApp = lazy(() => import('./App'));
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';
const loading = <div role="status" className="grid min-h-[60vh] place-items-center text-sm text-ink-muted">Opening page…</div>;

function LandingSession({ onLeave }: { onLeave: () => void }) {
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname !== '/') onLeave();
  }, [pathname, onLeave]);
  return pathname === '/' ? <Landing /> : loading;
}

/** Public visitors do not need dashboards, demo fixtures or product providers.
 * Hand off once, retaining the browser URL and history. After handoff the
 * original app owns every route, so its store and Messages shell stay mounted.
 * Auth capture and cache-clearing still run eagerly in main, before this root.
 */
export default function Startup() {
  const [product, setProduct] = useState(() => demoMode ||
    (window.location.pathname.replace(/\/$/, '') || '/') !== basename);
  const enterProduct = useCallback(() => setProduct(true), []);
  return product
    ? <Suspense fallback={loading}><ProductApp /></Suspense>
    : <BrowserRouter basename={basename}><LandingSession onLeave={enterProduct} /></BrowserRouter>;
}
