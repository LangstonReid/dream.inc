import { useLocation } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { DemoChrome } from '@/components/demo/demo-chrome';
import { demoBase, demoMode, DEMO_START_PATH } from '@/lib/runtime-mode';

const PUBLIC_DEMO_ENTRY_PATHS = new Set(['/', '/pricing', '/join', '/privacy']);


export function DemoEntryButton() {
  return (
    <a href={`${demoBase}${DEMO_START_PATH}`} data-testid="button-open-demo-top"
      className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-full border-2 border-[#bf9a67] bg-[#20150e] px-3 text-[12px] font-bold uppercase tracking-[0.04em] text-white shadow-[0_4px_18px_rgba(32,21,14,0.22)] transition hover:bg-[#3c291b] hover:shadow-[0_5px_24px_rgba(32,21,14,0.35)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-600 sm:min-h-[52px] sm:px-5 sm:text-[14px]">
      <span aria-hidden="true" className="hidden h-2 w-2 rounded-full bg-amber-300 sm:block" />
      Explore demo <ArrowUpRight aria-hidden="true" size={16}/>
    </a>
  );
}

function PublicDemoEntry() {
  const { pathname } = useLocation();
  return PUBLIC_DEMO_ENTRY_PATHS.has(pathname.replace(/\/$/, '') || '/')
    ? <a href={`${demoBase}${DEMO_START_PATH}`} className="fixed bottom-4 left-4 z-[100] rounded-full border border-line bg-ink px-4 py-3 text-sm text-paper shadow-lg" data-testid="button-open-demo">Explore demo</a>
    : null;
}

export function RoleSwitcher() {
  return demoMode ? <DemoChrome /> : <PublicDemoEntry />;
}
