import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Wordmark } from './wordmark';
import { MarketingNav } from './marketing-nav';
export { MarketingNav } from './marketing-nav';

export function MarketingFooter() {
  return (
    <footer className="border-t border-line bg-paper-2">
      <div className="wrap flex flex-col gap-10 py-14 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-4">
          <Wordmark />
          <p className="max-w-[32ch] text-[15px] text-ink-muted">People in your room who can help each other, introduced on purpose.</p>
        </div>
        <div className="flex flex-col gap-4 md:items-end">
          <a href="mailto:hello@dream.inc" className="tlink text-[15px]" data-testid="link-email">hello@dream.inc</a>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-ink-muted">
            <Link to="/privacy" className="tlink text-ink-muted">Privacy</Link>
          </div>
          <p className="eyebrow">dream.inc, {new Date().getFullYear()}</p>
        </div>
      </div>
    </footer>
  );
}

export function MarketingShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-[100dvh] bg-paper">
      <MarketingNav />
      <main>{children}</main>
      <MarketingFooter />
    </div>
  );
}
