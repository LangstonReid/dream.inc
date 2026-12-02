import { Link } from 'react-router-dom';
import { Suspense, lazy, useLayoutEffect, useRef, useState } from 'react';
import { HeroLoop } from '@/visuals/landing/HeroLoop';
import { QuoteCarousel } from '@/components/landing/QuoteCarousel';
import { Pricing } from '@/components/landing/Pricing';
import { landingEvent } from '@/lib/landing-analytics';
import { ScrollFillText } from '@/components/landing/ScrollFillText';
import { CountUp } from '@/components/landing/CountUp';
import { LiteYouTube } from '@/components/landing/LiteYouTube';
import { HowItWorks } from '@/components/landing/HowItWorks';
import { Faq } from '@/components/landing/Faq';
import { useInView, useMediaQuery, useReducedMotion } from '@/hooks/landing/motion';

const Constellation = lazy(() => import('@/components/landing/Constellation'));
import { Wordmark } from '@/components/wordmark';
import {
  FAQ, FINAL_CTA, FOOTER, FOUNDERS, HERO, HERO_PROOF, HOW, IS_PRODUCTION, ORGANIZER,
  PILOTS, PILOT_LOGOS, PREVIEW_NOTICE, PRICING, ROUTES, STATEMENT, STATEMENT_EYEBROW, STEPS, WHY, showStat,
  type Pilot,
} from '@/content/landing';

export const ctaClick = (label: string, location: string) => () => landingEvent('cta_click', { label, location });

function PilotCard({ p }: { p: Pilot }) {
  const [ref, inView] = useInView<HTMLElement>({ threshold: 0.4, once: true });
  return (
    <article ref={ref} className="lp-pilot" data-testid={`card-pilot-${p.id}`}>
      <p className="lp-eyebrow">
        {p.eyebrow}
        {!p.verified && <span className="lp-tag-pending">Unverified</span>}
      </p>
      <dl className="lp-pilot__stats">
        {p.stats.map((st, i) => (
          <div key={st.label}>
            <dt>{st.label}</dt>
            <dd><CountUp to={st.value} start={inView} delay={i * 120} testId={`text-pilot-${p.id}-${st.label.replace(/\s+/g, '-')}`} /></dd>
          </div>
        ))}
      </dl>
      <p className="lp-pilot__caption">{p.caption}</p>
    </article>
  );
}

function WalkBullets() {
  const reduced = useReducedMotion();
  const [ref, inView] = useInView<HTMLUListElement>({ threshold: 0.3, once: true });
  return (
    <ul ref={ref} className="lp-stagger" data-in={reduced || inView}>
      {WHY.walkBullets.map((b, i) => <li key={b} style={{ transitionDelay: `${i * 50}ms` }}>{b}</li>)}
    </ul>
  );
}

function Av({ initials, tone }: { initials: string; tone: string }) {
  return <span className="lp-av" style={{ background: `var(--av-${tone})`, color: 'var(--ink)' }}>{initials}</span>;
}

export function PreviewNotice() {
  if (IS_PRODUCTION) return null;
  return (
    <div className="lp-notice" role="note" data-testid="notice-preview-verification">
      <div className="lp-wrap"><strong>Preview</strong><span>{PREVIEW_NOTICE}</span></div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="lp-hero" aria-labelledby="hero-title" data-testid="section-hero">
      <div className="lp-wrap lp-hero__grid">
        <div className="lp-hero__text lp-enter">
          <p className="lp-eyebrow">{HERO.eyebrow}</p>
          <h1 id="hero-title" className="lp-h1" data-testid="text-hero-title">
            {HERO.h1Lead} <em>{HERO.h1Accent}</em>
          </h1>
          <p className="lp-lead" data-testid="text-hero-lead">{HERO.lead}</p>
          <div className="lp-hero__ctas">
            <Link to={ROUTES.getStarted} className="lp-btn lp-btn--primary" data-lp-primary="on" onClick={ctaClick(HERO.primary, 'hero')} data-testid="button-hero-get-started">{HERO.primary}</Link>
            <a href={ROUTES.demo} className="lp-btn lp-btn--outline" onClick={ctaClick(HERO.secondary, 'hero')} data-testid="button-hero-demo">{HERO.secondary}</a>
          </div>
          {showStat(HERO_PROOF) && (
            <p className="lp-proof" data-testid="text-hero-proof">
              <span className="lp-proof__dot" aria-hidden="true" />
              <span>
                <strong>{HERO_PROOF.accepted} of {HERO_PROOF.total} introductions accepted</strong> {HERO.proofSuffix}
                {!HERO_PROOF.verified && <span className="lp-tag-pending">Unverified</span>}
              </span>
            </p>
          )}
        </div>
        <div className="lp-hero__visual lp-enter-visual"><HeroLoop /></div>
      </div>
    </section>
  );
}

export function Statement() {
  return <ScrollFillText text={STATEMENT} eyebrow={STATEMENT_EYEBROW} eyebrowId="statement-eyebrow" />;
}

export function LogoStrip() {
  const reduced = useReducedMotion();
  const small = useMediaQuery('(max-width: 639px)');
  const rowRef = useRef<HTMLUListElement>(null);
  const [overflow, setOverflow] = useState(false);
  const [paused, setPaused] = useState(false);
  useLayoutEffect(() => {
    const el = rowRef.current;
    if (!el || !small) { setOverflow(false); return; }
    setOverflow(el.scrollWidth > el.clientWidth + 1);
  }, [small]);
  if (IS_PRODUCTION && !PILOT_LOGOS.permissionConfirmed) return null;
  const marquee = small && overflow && !reduced;
  const items = PILOT_LOGOS.names.map((n) => <li key={n} data-testid={`text-logo-${n.toLowerCase().replace(/\W/g, '')}`}>{n}</li>);
  return (
    <section className="lp-logos" aria-labelledby="logos-title" data-testid="section-logos" data-mode={marquee ? 'marquee' : 'static'}>
      <div className="lp-wrap">
        <h2 id="logos-title" className="lp-eyebrow">{PILOT_LOGOS.eyebrow}</h2>
        {marquee ? (
          <div className="lp-marquee" data-paused={paused} onTouchStart={() => setPaused(true)} onTouchEnd={() => setPaused(false)} onTouchCancel={() => setPaused(false)}>
            <div className="lp-marquee__track">
              <ul>{items}</ul>
              <ul aria-hidden="true">{PILOT_LOGOS.names.map((n) => <li key={n}>{n}</li>)}</ul>
            </div>
          </div>
        ) : (
          <ul ref={rowRef} className={small ? 'lp-logos__measure' : undefined}>{items}</ul>
        )}
      </div>
    </section>
  );
}

export function WhyItMatters() {
  const pilots = PILOTS.filter(showStat);
  return (
    <section id="customers" className="lp-dark lp-section" aria-labelledby="why-title" data-testid="section-why">
      <div className="lp-wrap">
        <div className="lp-why__head">
          <div>
            <p className="lp-eyebrow">{WHY.eyebrow}</p>
            <h2 id="why-title" className="lp-h2">{WHY.h2}</h2>
          </div>
          <div className="lp-why__body"><p>{WHY.body1}</p><p>{WHY.body2}</p></div>
        </div>
        {pilots.length > 0 ? (
          <div className="lp-pilots">
            {pilots.map((p) => <PilotCard key={p.id} p={p} />)}
          </div>
        ) : (
          <p className="lp-pending-strip" data-testid="text-pilots-pending">{WHY.pendingNote}</p>
        )}
        <div className="lp-walk" data-testid="card-walk-away">
          <div>
            <p className="lp-eyebrow">{WHY.walkEyebrow}</p>
            <h3>{WHY.walkHeadline}</h3>
          </div>
          <WalkBullets />
        </div>
      </div>
    </section>
  );
}

export { HowItWorks };

export function FromOrganizer() {
  const o = ORGANIZER;
  return (
    <section className="lp-org-sec lp-section" aria-labelledby="organizer-title" data-testid="section-organizer">
      <div className="lp-wrap">
        <h2 id="organizer-title" className="lp-eyebrow">
          {o.eyebrow}<span className="lp-example-tag" data-testid="text-quote-example">{o.exampleLabel}</span>
        </h2>
        <QuoteCarousel />
      </div>
    </section>
  );
}

export { Pricing };

export function Founders() {
  return (
    <section className="lp-section" style={{ background: 'var(--paper-2)' }} aria-labelledby="founders-title" data-testid="section-founders">
      <div className="lp-wrap">
        <p className="lp-eyebrow">{FOUNDERS.eyebrow}</p>
        <h2 id="founders-title" className="lp-h2" style={{ maxWidth: '20ch' }}>{FOUNDERS.h2}</h2>
        <LiteYouTube />
        <ul className="lp-founders__people">
          {FOUNDERS.people.map((p) => (
            <li key={p.name} data-testid={`text-founder-${p.name.split(' ')[0].toLowerCase()}`}><strong>{p.name}</strong><span>{p.role}</span></li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export { Faq };

export function FinalCta() {
  return (
    <section className="lp-dark lp-final lp-section" aria-labelledby="final-title" data-testid="section-final-cta">
      <div className="lp-final__field" aria-hidden="true">
        <Suspense fallback={null}><Constellation /></Suspense>
      </div>
      <div className="lp-wrap lp-final__content">
        <h2 id="final-title" className="lp-h2">{FINAL_CTA.h2Lead} <em>{FINAL_CTA.h2Accent}</em></h2>
        <div className="lp-final__ctas">
          <Link to={ROUTES.getStarted} className="lp-btn lp-btn--primary" data-lp-primary="on" onClick={ctaClick(FINAL_CTA.primary, 'final')} data-testid="button-final-get-started">{FINAL_CTA.primary}</Link>
          <a href={ROUTES.bookDemo} className="lp-btn lp-btn--night" onClick={ctaClick(FINAL_CTA.secondary, 'final')} data-testid="button-final-book-demo">{FINAL_CTA.secondary}</a>
        </div>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="lp-footer" data-testid="landing-footer">
      <div className="lp-wrap lp-footer__grid">
        <div>
          <Wordmark />
          <p className="lp-footer__tag">{FOOTER.tagline}</p>
        </div>
        <div className="lp-footer__right">
          <ul className="lp-footer__links">
            <li><a href={ROUTES.email} data-testid="link-footer-email">{FOOTER.email}</a></li>
            {FOOTER.pendingLabels.map((l) => <li key={l}><span className="lp-footer__pending" data-testid={`text-footer-${l.toLowerCase()}`}>{l}</span></li>)}
            <li><Link to={ROUTES.privacy} data-testid="link-footer-privacy">{FOOTER.privacy}</Link></li>
            <li><Link to={ROUTES.invite} onClick={ctaClick(FOOTER.invite, 'footer')} data-testid="link-footer-invite">{FOOTER.invite}</Link></li>
          </ul>
          <p className="lp-footer__copy">{FOOTER.copyright}</p>
        </div>
      </div>
    </footer>
  );
}
