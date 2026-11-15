import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { Wordmark } from './dream';
import { DemoEntryButton } from './role-switcher';

export function MarketingNav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper">
      <div className="wrap flex h-[80px] items-center justify-between gap-2 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-3">
        <div className="flex items-center gap-3">
        <Wordmark className="!w-[80px] min-[380px]:!w-[100px] sm:!w-[124px]" />
        <nav className="hidden items-center gap-1 xl:flex" aria-label="Main">
          <a href="/#product" className="btn btn-ghost" data-testid="link-product">Product</a>
          <Link to="/pricing" className="btn btn-ghost" data-testid="link-pricing">Pricing</Link>
        </nav>
        </div>
        <DemoEntryButton />
        <div className="flex items-center justify-end gap-2 lg:justify-self-end">
        <Link to="/signin" className="btn btn-ghost hidden xl:inline-flex" data-testid="link-signin">Sign in</Link>
        <div className="hidden items-center gap-2 lg:flex">
          <Link to="/org/events/new" className="btn btn-outline hidden xl:inline-flex" data-testid="button-host-event">Host an event</Link>
          <Link to="/join" className="btn btn-ink" data-testid="button-join-link">Join with a link</Link>
        </div>
        <button className="icon-btn xl:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((v) => !v)} data-testid="button-menu">
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-line bg-paper xl:hidden">
          <div className="wrap flex flex-col gap-1 py-4">
            <a href="/#product" onClick={() => setOpen(false)} className="navlink">Product</a>
            <Link to="/pricing" onClick={() => setOpen(false)} className="navlink">Pricing</Link>
            <Link to="/signin" onClick={() => setOpen(false)} className="navlink">Sign in</Link>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link to="/org/events/new" className="btn btn-outline">Host an event</Link>
              <Link to="/join" onClick={() => setOpen(false)} className="btn btn-ink">Join with a link</Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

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
            <Link to="/404" className="tlink text-ink-muted">Terms</Link>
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
