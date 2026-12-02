import { useId, useRef, useState, type MouseEventHandler } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { Wordmark } from './wordmark';
import { DemoEntryButton } from './demo-entry-button';

export function MarketingNav({ productHref = '/#product', onProductClick, onNavigate, testId = 'marketing-nav', productActive = false }: {
  productHref?: string;
  onProductClick?: MouseEventHandler<HTMLAnchorElement>;
  onNavigate?: (label: string) => void;
  testId?: string;
  productActive?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper" data-testid={testId}
      onClickCapture={event => {
        const link = (event.target as Element).closest('a');
        const label = link?.textContent?.trim();
        if (label) onNavigate?.(label);
      }}
      onKeyDown={event => {
        if (event.key === 'Escape' && open) { setOpen(false); button.current?.focus(); }
      }}>
      <div className="wrap flex h-[80px] items-center justify-between gap-2 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-3">
        <div className="flex items-center gap-3">
          <Wordmark className="!w-[80px] min-[380px]:!w-[100px] sm:!w-[124px]" />
          <nav className="hidden items-center gap-1 xl:flex" aria-label="Main">
            <a href={productHref} onClick={onProductClick} className="btn btn-ghost marketing-nav__product" aria-current={productActive ? 'location' : undefined} data-testid="link-product">Product</a>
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
          <button ref={button} className="icon-btn xl:hidden" aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open} aria-controls={menuId} onClick={() => setOpen(value => !value)} data-testid="button-menu">
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>
      {open && (
        <div id={menuId} className="border-t border-line bg-paper xl:hidden" data-testid="marketing-nav-menu">
          <div className="wrap flex flex-col gap-1 py-4">
            <a href={productHref} onClick={event => { onProductClick?.(event); setOpen(false); }} className="navlink" aria-current={productActive ? 'location' : undefined} data-testid="link-mobile-product">Product</a>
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
