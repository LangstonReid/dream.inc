import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import App from './Startup';
import { ErrorBoundary } from '@/components/error-boundary';
import { liveEnabled, requireSupabase } from '@/lib/live/client';

import './index.css';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1 }, mutations: { retry: false } },
});

if (liveEnabled) {
  let accountId: string | null | undefined;
  const { data } = requireSupabase().auth.onAuthStateChange((_event, session) => {
    const nextId = session?.user.id ?? null;
    if (accountId !== undefined && accountId !== nextId) queryClient.clear();
    accountId = nextId;
  });
  import.meta.hot?.dispose(() => data.subscription.unsubscribe());
}

createRoot(document.getElementById('root')!, {
  // Keeps caught errors off reportError(), which would raise the dev overlay.
  onCaughtError: (error, errorInfo) => {
    console.error(error, errorInfo.componentStack);
  },
}).render(
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </ErrorBoundary>,
);
