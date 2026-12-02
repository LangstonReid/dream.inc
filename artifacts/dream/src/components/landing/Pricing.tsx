import { useState } from 'react';
import { Link } from 'react-router-dom';
import { landingEvent } from '@/lib/landing-analytics';
import { PRICING, PRICING_FIT } from '@/content/landing';

/**
 * Pricing with the "Which fits you?" selector. Default: no plan chosen, both CTAs outline.
 * The chosen plan alone turns purple, keeping one primary action on screen.
 */
export function Pricing() {
  const [fit, setFit] = useState<string | null>(null);
  return (
    <section id="pricing" className="lp-section" aria-labelledby="pricing-title" data-testid="section-pricing">
      <div className="lp-wrap">
        <p className="lp-eyebrow">{PRICING.eyebrow}</p>
        <h2 id="pricing-title" className="lp-h2">{PRICING.h2}</h2>
        <fieldset className="lp-fit-sel" data-testid="group-pricing-fit">
          <legend>{PRICING_FIT.legend}</legend>
          <div className="lp-fit-sel__track">
            {PRICING_FIT.options.map((o) => (
              <label key={o.id} data-checked={fit === o.id}>
                <input
                  type="radio"
                  name="lp-pricing-fit"
                  value={o.id}
                  checked={fit === o.id}
                  onChange={() => { setFit(o.id); landingEvent('pricing_fit_select', { option: o.id }); }}
                  data-testid={`radio-fit-${o.id}`}
                />
                <span>{o.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="lp-plans" data-fit={fit ?? 'none'}>
          {PRICING.plans.map((p) => {
            const chosen = fit === p.id;
            const state = fit === null ? 'neutral' : chosen ? 'chosen' : 'dimmed';
            return (
              <article key={p.id} className="lp-plan" data-state={state} data-testid={`card-plan-${p.id}`}>
                <h3 className="lp-eyebrow">{p.eyebrow}</h3>
                <p className="lp-plan__price" data-testid={`text-price-${p.id}`}><span>{p.price}</span><span>{p.cadence}</span></p>
                <p className="lp-plan__desc">{p.description}</p>
                <ul>{p.includes.map((i) => <li key={i}>{i}</li>)}</ul>
                <div className="lp-plan__cta">
                  <Link
                    to={p.href}
                    className={`lp-btn ${chosen ? 'lp-btn--primary' : 'lp-btn--outline'}`}
                    data-lp-primary={chosen ? 'on' : 'off'}
                    onClick={() => landingEvent('cta_click', { label: p.cta, location: `pricing_${p.id}` })}
                    data-testid={`button-plan-${p.id}`}
                  >{p.cta}</Link>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
