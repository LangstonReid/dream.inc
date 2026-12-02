import { useLocation } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { DemoChrome } from '@/components/demo/demo-chrome';
import { demoBase, demoMode, DEMO_START_PATH } from '@/lib/runtime-mode';
import { DEMO_ENTRY_STYLE } from './demo-entry-button';
export { DemoEntryButton } from './demo-entry-button';

const PUBLIC_DEMO_ENTRY_PATHS = new Set(['/', '/pricing', '/join', '/privacy']);

function PublicDemoEntry() {
  const { pathname } = useLocation();
  const landing = (pathname.replace(/\/$/, '') || '/') === '/';
  return PUBLIC_DEMO_ENTRY_PATHS.has(pathname.replace(/\/$/, '') || '/')
    ? <a href={`${demoBase}${DEMO_START_PATH}`} className={landing ? `fixed bottom-4 left-4 z-[100] ${DEMO_ENTRY_STYLE}` : 'fixed bottom-4 left-4 z-[100] rounded-full border border-line bg-ink px-4 py-3 text-sm text-paper shadow-lg'} data-testid="button-open-demo">Explore demo{landing && <ArrowUpRight aria-hidden="true" size={16}/>}</a>
    : null;
}

export function RoleSwitcher() {
  return demoMode ? <DemoChrome /> : <PublicDemoEntry />;
}
