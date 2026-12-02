import { ArrowUpRight } from 'lucide-react';
import { demoBase, DEMO_START_PATH } from '@/lib/runtime-mode';

export const DEMO_ENTRY_STYLE = 'inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-full border-[3px] border-paper bg-[var(--dream-purple)] px-4 text-[14px] font-semibold tracking-normal text-white shadow-[0_0_0_1px_var(--line),0_3px_10px_rgba(90,63,214,0.12)] transition-colors hover:bg-[var(--dream-purple-deep)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--dream-purple)] sm:min-h-[52px] sm:px-5 sm:text-[15px]';

export function DemoEntryButton() {
  return (
    <a href={`${demoBase}${DEMO_START_PATH}`} data-testid="button-open-demo-top" className={DEMO_ENTRY_STYLE}>
      Explore demo <ArrowUpRight aria-hidden="true" size={16}/>
    </a>
  );
}
