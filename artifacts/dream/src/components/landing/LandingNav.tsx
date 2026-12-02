import { useState } from 'react';
import { Link } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { Menu, X } from 'lucide-react';
import { Wordmark } from '@/components/dream';
import { NAV, ROUTES } from '@/content/landing';

export function LandingNav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="lp-nav" data-testid="landing-nav">
      <div className="lp-wrap lp-nav__inner">
        <Wordmark className="!w-[104px] sm:!w-[116px]" />
        <nav aria-label="Main" className="lp-nav__main">
          <ul className="lp-nav__center">
            {NAV.sections.map((s) => (
              <li key={s.id}>
                <a href={s.href} className="lp-text-link" data-testid={`link-nav-${s.id}`}>{s.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="lp-nav__right">
          <Link to={ROUTES.signIn} className="lp-text-link" data-testid="link-nav-signin">{NAV.signIn}</Link>
          <Link to={ROUTES.invite} className="lp-quiet-link" data-testid="link-nav-invite">{NAV.invite}</Link>
          <Link to={ROUTES.getStarted} className="lp-btn lp-btn--primary lp-btn--sm" data-testid="button-nav-get-started">{NAV.getStarted}</Link>
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger className="lp-nav__menu-btn" aria-label={NAV.menuOpen} data-testid="button-nav-menu">
              <Menu size={20} aria-hidden="true" />
            </Dialog.Trigger>
            <Dialog.Portal>
              <div className="lp">
                <Dialog.Overlay className="lp-sheet-overlay" />
                <Dialog.Content className="lp-sheet" aria-describedby={undefined} data-testid="sheet-nav-menu">
                  <Dialog.Title className="sr-only">Menu</Dialog.Title>
                  <div className="lp-sheet__top">
                    <Wordmark className="!w-[104px]" />
                    <Dialog.Close className="lp-nav__menu-btn" style={{ display: 'inline-flex' }} aria-label={NAV.menuClose} data-testid="button-nav-menu-close">
                      <X size={20} aria-hidden="true" />
                    </Dialog.Close>
                  </div>
                  <nav aria-label="Mobile">
                    <ul className="lp-sheet__list">
                      {NAV.sections.map((s) => (
                        <li key={s.id}>
                          <a href={s.href} onClick={() => setOpen(false)} data-testid={`link-sheet-${s.id}`}>{s.label}</a>
                        </li>
                      ))}
                    </ul>
                  </nav>
                  <div className="lp-sheet__foot">
                    <Link to={ROUTES.signIn} onClick={() => setOpen(false)} className="lp-text-link" data-testid="link-sheet-signin">{NAV.signIn}</Link>
                    <Link to={ROUTES.invite} onClick={() => setOpen(false)} className="lp-quiet-link" data-testid="link-sheet-invite">{NAV.invite}</Link>
                  </div>
                </Dialog.Content>
              </div>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </div>
    </header>
  );
}
