import { Link } from 'react-router-dom';
import { Check, Plus } from 'lucide-react';
import { Wordmark } from '@/components/dream';
import {
  FAQ, FINAL_CTA, FOOTER, FOUNDERS, HERO, HERO_PROOF, HERO_VISUAL, HOW, IS_PRODUCTION, ORGANIZER,
  PILOTS, PILOT_LOGOS, PREVIEW_NOTICE, PRICING, ROUTES, STATEMENT, STATEMENT_EYEBROW, STEPS, WHY, showStat,
  type Step,
} from '@/content/landing';

function Av({ initials, tone }: { initials: string; tone: string }) {
  return <span className="lp-av" style={{ background: `var(--av-${tone})` }}>{initials}</span>;
}

export function PreviewNotice() {
  if (IS_PRODUCTION) return null;
  return (
    <div className="lp-notice" role="note" data-testid="notice-preview-verification">
      <div className="lp-wrap"><strong>Preview</strong><span>{PREVIEW_NOTICE}</span></div>
    </div>
  );
}

function HeroVisual() {
  const v = HERO_VISUAL;
  return (
    <div className="lp-tray" data-testid="visual-hero" data-phase="static-stage">
      <p className="sr-only">{HERO.srDescription}</p>
      <span className="lp-tray__label" aria-hidden="true">{v.sampleLabel}</span>
      <div aria-hidden="true">
        <div className="lp-frame">
          <div className="lp-frame__chrome">
            <div className="lp-frame__dots"><span /><span /><span /></div>
            <div className="lp-frame__url">{v.url}</div>
          </div>
          <div className="lp-frame__body">
            <div className="lp-org">
              <span className="lp-org__logo">{v.org.initial}</span>
              <div>
                <p className="lp-org__name">{v.org.name}</p>
                <p className="lp-org__meta">{v.org.members} {v.org.meta}</p>
              </div>
              <span className="lp-pill-static">{v.org.action}</span>
            </div>
            <div className="lp-tabs">
              {v.tabs.map((t, i) => <span key={t.label} data-active={i === 0}>{t.label} {t.count}</span>)}
            </div>
            <div className="lp-match">
              <div className="lp-match__head">
                <span className="lp-avs"><Av {...v.featured.a} /><Av {...v.featured.b} /></span>
                <span className="lp-match__names">{v.featured.names}</span>
                <span className="lp-fit lp-fit--good">{v.featured.fit}</span>
              </div>
              <p className="lp-match__reason">{v.featured.reason}</p>
              <div className="lp-match__actions">
                <span className="lp-fake-btn lp-fake-btn--primary">{v.featured.approve}</span>
                <span className="lp-fake-btn">{v.featured.skip}</span>
              </div>
            </div>
            <div style={{ marginTop: 8 }}>
              {v.rows.map((r) => (
                <div className="lp-row" key={r.names}>
                  <span>{r.names} · {r.topic}</span>
                  <span className={`lp-fit lp-fit--${r.tone}`}>{r.fit}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="lp-toast">
          <span className="lp-toast__check"><Check size={12} strokeWidth={3} /></span>
          {v.toast}
        </div>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="lp-hero" aria-labelledby="hero-title" data-testid="section-hero">
      <div className="lp-wrap lp-hero__grid">
        <div className="lp-hero__text">
          <p className="lp-eyebrow">{HERO.eyebrow}</p>
          <h1 id="hero-title" className="lp-h1" data-testid="text-hero-title">
            {HERO.h1Lead} <em>{HERO.h1Accent}</em>
          </h1>
          <p className="lp-lead" data-testid="text-hero-lead">{HERO.lead}</p>
          <div className="lp-hero__ctas">
            <Link to={ROUTES.getStarted} className="lp-btn lp-btn--primary" data-testid="button-hero-get-started">{HERO.primary}</Link>
            <a href={ROUTES.demo} className="lp-btn lp-btn--outline" data-testid="button-hero-demo">{HERO.secondary}</a>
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
        <div className="lp-hero__visual"><HeroVisual /></div>
      </div>
    </section>
  );
}

export function Statement() {
  return (
    <section className="lp-statement lp-section" aria-labelledby="statement-eyebrow" data-testid="section-statement">
      <div className="lp-wrap">
        <h2 id="statement-eyebrow" className="lp-eyebrow">{STATEMENT_EYEBROW}</h2>
        <p className="lp-statement__text" data-testid="text-statement">{STATEMENT}</p>
      </div>
    </section>
  );
}

export function LogoStrip() {
  if (IS_PRODUCTION && !PILOT_LOGOS.permissionConfirmed) return null;
  return (
    <section className="lp-logos" aria-labelledby="logos-title" data-testid="section-logos">
      <div className="lp-wrap">
        <h2 id="logos-title" className="lp-eyebrow">{PILOT_LOGOS.eyebrow}</h2>
        <ul>
          {PILOT_LOGOS.names.map((n) => <li key={n} data-testid={`text-logo-${n.toLowerCase().replace(/\W/g, '')}`}>{n}</li>)}
        </ul>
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
            {pilots.map((p) => (
              <article key={p.id} className="lp-pilot" data-testid={`card-pilot-${p.id}`}>
                <p className="lp-eyebrow">
                  {p.eyebrow}
                  {!p.verified && <span className="lp-tag-pending">Unverified</span>}
                </p>
                <dl className="lp-pilot__stats">
                  {p.stats.map((s) => (
                    <div key={s.label}>
                      <dt>{s.label}</dt>
                      <dd data-testid={`text-pilot-${p.id}-${s.label.replace(/\s+/g, '-')}`}>{s.value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="lp-pilot__caption">{p.caption}</p>
              </article>
            ))}
          </div>
        ) : (
          <p className="lp-pending-strip" data-testid="text-pilots-pending">{WHY.pendingNote}</p>
        )}
        <div className="lp-walk" data-testid="card-walk-away">
          <div>
            <p className="lp-eyebrow">{WHY.walkEyebrow}</p>
            <h3>{WHY.walkHeadline}</h3>
          </div>
          <ul>{WHY.walkBullets.map((b) => <li key={b}>{b}</li>)}</ul>
        </div>
      </div>
    </section>
  );
}

function StepStage({ step }: { step: Step }) {
  const s = step.stage;
  return (
    <div className="lp-tray lp-stage" data-testid={`visual-step-${step.n}`} data-phase="static-stage">
      <div className="lp-stage__card">
        <div className="lp-stage__kind">
          <span>{s.url ?? s.kind}</span>
          <span>Sample data</span>
        </div>
        <ul className="lp-stage__lines">{s.lines.map((l) => <li key={l}>{l}</li>)}</ul>
      </div>
      <p className="lp-stage__caption">{s.caption}</p>
    </div>
  );
}

export function HowItWorks() {
  return (
    <section id="how" className="lp-section" aria-labelledby="how-title" data-testid="section-how">
      <div className="lp-wrap">
        <p className="lp-eyebrow">{HOW.eyebrow}</p>
        <h2 id="how-title" className="lp-h2 lp-how__h2">
          {HOW.h2Line1}<br /><strong>{HOW.h2Line2}</strong>
        </h2>
        <ol className="lp-steps">
          {STEPS.map((step) => (
            <li key={step.id} className="lp-step" data-testid={`step-${step.n}`}>
              <div>
                <div className="lp-step__meta">
                  <span className="lp-step__n">{step.n}</span>
                  <span className={`lp-actor lp-actor--${step.actor}`}>{step.actor}</span>
                  {step.time && <span className="lp-time">{step.time}</span>}
                </div>
                <h3 className="lp-h3">{step.title}</h3>
                <div className="lp-step__body">{step.body.map((b) => <p key={b} className="lp-body">{b}</p>)}</div>
              </div>
              <StepStage step={step} />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function FromOrganizer() {
  const o = ORGANIZER;
  return (
    <section className="lp-org-sec lp-section" aria-labelledby="organizer-title" data-testid="section-organizer">
      <div className="lp-wrap">
        <h2 id="organizer-title" className="lp-eyebrow">
          {o.eyebrow}<span className="lp-example-tag" data-testid="text-quote-example">{o.exampleLabel}</span>
        </h2>
        <div className="lp-quote-grid">
          <figure className="lp-quote">
            <blockquote data-testid="text-organizer-quote">{o.quote}</blockquote>
            <figcaption>
              <span className="lp-av" style={{ background: 'var(--logo-navy)', width: 44, height: 44, fontSize: 16 }} aria-hidden="true">{o.person.initials}</span>
              <div><strong>{o.person.name}</strong><span>{o.person.role}</span></div>
            </figcaption>
            <p className="lp-example-note">{o.exampleNote}</p>
          </figure>
          <article className="lp-introcard" data-testid="card-one-introduction">
            <p className="lp-eyebrow">{o.intro.eyebrow}</p>
            <span className="lp-avs" style={{ marginTop: 16 }} aria-hidden="true">{o.intro.avatars.map((a) => <Av key={a.initials} {...a} />)}</span>
            <h3>{o.intro.title}</h3>
            <p>{o.intro.body}</p>
            <span className="lp-chip-good">{o.intro.chip}</span>
          </article>
        </div>
      </div>
    </section>
  );
}

export function Pricing() {
  return (
    <section id="pricing" className="lp-section" aria-labelledby="pricing-title" data-testid="section-pricing">
      <div className="lp-wrap">
        <p className="lp-eyebrow">{PRICING.eyebrow}</p>
        <h2 id="pricing-title" className="lp-h2">{PRICING.h2}</h2>
        <div className="lp-plans">
          {PRICING.plans.map((p) => (
            <article key={p.id} className="lp-plan" data-testid={`card-plan-${p.id}`}>
              <h3 className="lp-eyebrow">{p.eyebrow}</h3>
              <p className="lp-plan__price" data-testid={`text-price-${p.id}`}><span>{p.price}</span><span>{p.cadence}</span></p>
              <p className="lp-plan__desc">{p.description}</p>
              <ul>{p.includes.map((i) => <li key={i}>{i}</li>)}</ul>
              <div className="lp-plan__cta">
                <Link to={p.href} className="lp-btn lp-btn--primary" data-testid={`button-plan-${p.id}`}>{p.cta}</Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Founders() {
  return (
    <section className="lp-section" style={{ background: 'var(--paper-2)' }} aria-labelledby="founders-title" data-testid="section-founders">
      <div className="lp-wrap">
        <p className="lp-eyebrow">{FOUNDERS.eyebrow}</p>
        <h2 id="founders-title" className="lp-h2" style={{ maxWidth: '20ch' }}>{FOUNDERS.h2}</h2>
        <div className="lp-founders__video" data-testid="placeholder-founder-video">
          <p>{FOUNDERS.thumbnailPlaceholder}</p>
        </div>
        <ul className="lp-founders__people">
          {FOUNDERS.people.map((p) => (
            <li key={p.name} data-testid={`text-founder-${p.name.split(' ')[0].toLowerCase()}`}><strong>{p.name}</strong><span>{p.role}</span></li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Faq() {
  return (
    <section className="lp-section" aria-labelledby="faq-title" data-testid="section-faq">
      <div className="lp-wrap lp-faq__grid">
        <div>
          <p className="lp-eyebrow">{FAQ.eyebrow}</p>
          <h2 id="faq-title" className="lp-h2">{FAQ.h2}</h2>
        </div>
        <div className="lp-faq__list">
          {FAQ.items.map((f, i) => (
            <details key={f.id} id={f.id} className="lp-faq__item" open={i === 0} {...{ name: 'landing-faq' }} data-testid={f.id}>
              <summary data-testid={`button-${f.id}`}>
                {f.q}
                <Plus size={20} className="lp-faq__icon" aria-hidden="true" />
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className="lp-dark lp-final lp-section" aria-labelledby="final-title" data-testid="section-final-cta">
      <div className="lp-wrap">
        <h2 id="final-title" className="lp-h2">{FINAL_CTA.h2Lead} <em>{FINAL_CTA.h2Accent}</em></h2>
        <div className="lp-final__ctas">
          <Link to={ROUTES.getStarted} className="lp-btn lp-btn--primary" data-testid="button-final-get-started">{FINAL_CTA.primary}</Link>
          <a href={ROUTES.bookDemo} className="lp-btn lp-btn--night" data-testid="button-final-book-demo">{FINAL_CTA.secondary}</a>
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
            <li><Link to={ROUTES.invite} data-testid="link-footer-invite">{FOOTER.invite}</Link></li>
          </ul>
          <p className="lp-footer__copy">{FOOTER.copyright}</p>
        </div>
      </div>
    </footer>
  );
}
