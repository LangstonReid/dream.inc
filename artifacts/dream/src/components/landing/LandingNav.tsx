import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { Menu, X } from 'lucide-react';
import { Wordmark } from '@/components/wordmark';
import { landingEvent } from '@/lib/landing-analytics';
import { NAV, ROUTES } from '@/content/landing';
import { useMediaQuery } from '@/hooks/landing/motion';
import { scrollToId } from '@/hooks/landing/scroll';

/** True while any in-page primary CTA marked data-lp-primary="on" is on screen. */
function useInPagePrimaryVisible() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const seen = new Map<Element, boolean>();
    const recompute = () => {
      let any = false;
      seen.forEach((v, el) => { if (v && el.isConnected && el.getAttribute('data-lp-primary') === 'on') any = true; });
      setVisible(any);
    };
    const io = new IntersectionObserver((es) => { es.forEach((e) => seen.set(e.target, e.isIntersecting)); recompute(); });
    const scan = () => {
      document.querySelectorAll('[data-lp-primary]').forEach((el) => {
        if (!seen.has(el)) { seen.set(el, false); io.observe(el); }
      });
      recompute();
    };
    scan();
    const root = document.querySelector('[data-testid="page-landing"]') ?? document.body;
    const mo = new MutationObserver(scan);
    mo.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-lp-primary'] });
    return () => { io.disconnect(); mo.disconnect(); };
  }, []);
  return visible;
}

export function LandingNav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const primaryVisible = useInPagePrimaryVisible();
  const isMobile = useMediaQuery('(max-width: 767px)');
  const pendingScroll = useRef<string | null>(null);

  // Border and background after 8px; hide on scroll down and show on scroll up, mobile only, after the hero.
  useEffect(() => {
    let lastY = window.scrollY;
    let raf = 0;
    const update = () => {
      raf = 0;
      const y = window.scrollY;
      setScrolled(y > 8);
      const hero = document.querySelector<HTMLElement>('[data-testid="section-hero"]');
      const heroBottom = hero ? hero.offsetTop + hero.offsetHeight : 600;
      if (!isMobile || y < heroBottom) setHidden(false);
      else if (Math.abs(y - lastY) > 4) setHidden(y > lastY);
      lastY = y;
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); if (raf) cancelAnimationFrame(raf); };
  }, [isMobile]);

  // Active section indicator: the anchored section in the viewport's middle third.
  useEffect(() => {
    const visible = new Set<string>();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) visible.add(e.target.id); else visible.delete(e.target.id); });
      const next = NAV.sections.find((s) => visible.has(s.id));
      setActive(next ? next.id : null);
    }, { rootMargin: '-33% 0px -33% 0px' });
    const attach = () => NAV.sections.forEach((s) => { const el = document.getElementById(s.id); if (el) io.observe(el); });
    attach();
    const t = window.setTimeout(attach, 1500); // lazily mounted sections
    return () => { io.disconnect(); clearTimeout(t); };
  }, []);

  const onSectionClick = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    scrollToId(id);
  };

  const onSheetSectionClick = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    pendingScroll.current = id;
    setOpen(false);
  };

  const cta = (label: string) => () => landingEvent('cta_click', { label, location: 'nav' });
  const showCta = !primaryVisible && !open;

  return (
    <header className="lp-nav" data-scrolled={scrolled} data-hidden={hidden && !open} data-testid="landing-nav">
      <div className="lp-wrap lp-nav__inner">
        <Wordmark className="!w-[104px] sm:!w-[116px]" />
        <nav aria-label="Main" className="lp-nav__main">
          <ul className="lp-nav__center">
            {NAV.sections.map((s) => (
              <li key={s.id}>
                <a
                  href={s.href}
                  className="lp-text-link lp-nav__link"
                  data-active={active === s.id}
                  aria-current={active === s.id ? 'location' : undefined}
                  onClick={(e) => onSectionClick(e, s.id)}
                  data-testid={`link-nav-${s.id}`}
                >{s.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="lp-nav__right">
          <Link to={ROUTES.signIn} className="lp-text-link" onClick={cta(NAV.signIn)} data-testid="link-nav-signin">{NAV.signIn}</Link>
          <Link to={ROUTES.invite} className="lp-quiet-link" onClick={cta(NAV.invite)} data-testid="link-nav-invite">{NAV.invite}</Link>
          <Link
            to={ROUTES.getStarted}
            className="lp-btn lp-btn--primary lp-btn--sm lp-nav__cta"
            data-shown={showCta}
            aria-hidden={!showCta}
            tabIndex={showCta ? undefined : -1}
            onClick={cta(NAV.getStarted)}
            data-testid="button-nav-get-started"
          >{NAV.getStarted}</Link>
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger className="lp-nav__menu-btn" aria-label={NAV.menuOpen} data-testid="button-nav-menu">
              <Menu size={20} aria-hidden="true" />
            </Dialog.Trigger>
            <Dialog.Portal>
              <div className="lp">
                <Dialog.Overlay className="lp-sheet-overlay" />
                <Dialog.Content
                  className="lp-sheet"
                  aria-describedby={undefined}
                  data-testid="sheet-nav-menu"
                  onCloseAutoFocus={(e) => {
                    const id = pendingScroll.current;
                    if (!id) return;
                    pendingScroll.current = null;
                    e.preventDefault();
                    // Focus moves to the section heading area; the menu button stays reachable.
                    requestAnimationFrame(() => scrollToId(id));
                  }}
                >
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
                          <a href={s.href} onClick={(e) => onSheetSectionClick(e, s.id)} data-testid={`link-sheet-${s.id}`}>{s.label}</a>
                        </li>
                      ))}
                    </ul>
                  </nav>
                  <div className="lp-sheet__foot">
                    <Link to={ROUTES.signIn} onClick={() => { cta(NAV.signIn)(); setOpen(false); }} className="lp-text-link" data-testid="link-sheet-signin">{NAV.signIn}</Link>
                    <Link to={ROUTES.invite} onClick={() => { cta(NAV.invite)(); setOpen(false); }} className="lp-quiet-link" data-testid="link-sheet-invite">{NAV.invite}</Link>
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
