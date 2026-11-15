import { Link } from 'react-router-dom';
import { ArrowRight, Plus } from 'lucide-react';
import { MarketingShell } from '@/components/marketing-shell';
import { Avatar, BrowserFrame, Eyebrow, Page, SectionHead } from '@/components/dream';
import { faqs, pilotLogos, pilotStats, plans, steps } from '@/data/content';
import { matches } from '@/data/matches';
import { peopleById } from '@/data/people';

function HeroMatch() {
  const m = matches[0];
  const a = peopleById[m.aId];
  const b = peopleById[m.bId];
  return (
    <div className="p-5 sm:p-7">
      <div className="flex items-center justify-between">
        <p className="eyebrow">New for you</p>
        <p className="eyebrow">The Long Table</p>
      </div>
      <div className="card mt-4 p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Avatar name={a.name} size={38} />
          <span className="text-[14px] text-ink-muted" aria-hidden>↔</span>
          <Avatar name={b.name} size={38} />
        </div>
        <p className="person-name mt-4">{b.name}</p>
        <p className="text-[14px] text-ink-muted">{b.bio}</p>
        <p className="mt-4 rounded-xl bg-paper-2 px-3.5 py-2.5 text-[14px]">
          <span className="font-medium text-ink">For:</span> {m.reason}
        </p>
        <p className="eyebrow mt-4">Their give</p>
        <p className="mt-1 text-[15px] text-ink-2">{b.give}</p>
        <div className="mt-5 flex items-center gap-2">
          <span className="btn btn-ink pointer-events-none">Message</span>
          <span className="text-[13px] text-ink-muted">First message already written</span>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <MarketingShell>
      <Page>
        {/* Hero */}
        <section className="dot-grid border-b border-line">
          <div className="wrap grid items-center gap-12 py-16 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:py-28">
            <div>
              <Eyebrow>For events and communities</Eyebrow>
              <h1 className="h1 mt-5 max-w-[14ch] lg:text-[64px]">
                The right person is already in the room. <em>Now you can find them.</em>
              </h1>
              <p className="mt-6 max-w-[46ch] text-[18px] leading-[1.6] text-ink-2">
                Dream matches the people at your event by what they want and what they can offer, then makes the introduction.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Link to="/org/events/new" className="btn btn-accent" data-testid="button-hero-host">
                  Host an event <ArrowRight size={16} />
                </Link>
                <Link to="/i/long-table" className="btn btn-outline" data-testid="button-hero-join">
                  Join with a link
                </Link>
              </div>
              <p className="caption mt-6">Used at dinners, cohorts, and alumni networks from Martha's Vineyard to Kendall Square.</p>
            </div>
            <BrowserFrame>
              <HeroMatch />
            </BrowserFrame>
          </div>
        </section>

        {/* Logos */}
        <section className="border-b border-line bg-paper">
          <div className="wrap py-10">
            <p className="eyebrow text-center">Piloted with</p>
            <ul className="mt-6 grid grid-cols-2 items-center gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-6">
              {pilotLogos.map((l, i) => (
                <li key={l} className={['text-center text-[22px] text-ink-muted/80 select-none', i % 3 === 0 ? 'font-display italic tracking-[-0.02em]' : i % 3 === 1 ? 'font-mono uppercase tracking-[0.18em] text-[17px]' : 'font-semibold tracking-[-0.04em]'].join(' ')}>
                  {l}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Dark stats */}
        <section className="bg-espresso text-paper">
          <div className="wrap section">
            <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:items-end">
              <div>
                <p className="eyebrow text-paper/60">Results from real pilots</p>
                <h2 className="h2 mt-4 !text-paper">
                  Networking is random. <em>Matching isn't.</em>
                </h2>
              </div>
              <p className="max-w-[48ch] text-[17px] text-paper/75 lg:justify-self-end">
                At most events, you meet whoever is standing near the bar. Here is what happened when the room knew what everyone needed.
              </p>
            </div>
            <div className="mt-14 grid gap-4 md:grid-cols-3">
              {pilotStats.map((p) => (
                <div key={p.place} className="rounded-[20px] border border-paper/15 p-6 lg:p-8">
                  <p className="eyebrow text-paper/60">{p.place}</p>
                  <div className="mt-6 grid grid-cols-3 gap-3">
                    {[
                      [p.signups, 'Sign-ups'],
                      [p.matches, 'Matches'],
                      [p.intros, 'Accepted intros'],
                    ].map(([n, l]) => (
                      <div key={l as string}>
                        <p className="font-display text-[44px] leading-none tracking-[-0.03em] lg:text-[56px]">{n}</p>
                        <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.08em] text-paper/60">{l}</p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-6 text-[14px] text-paper/60">{p.kind}</p>
                </div>
              ))}
              <div className="rounded-[20px] border border-paper/15 bg-paper/[0.04] p-6 lg:p-8">
                <p className="eyebrow text-paper/60">Both pilots together</p>
                <p className="mt-6 font-display text-[56px] leading-none tracking-[-0.03em]">32 of 34</p>
                <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.08em] text-paper/60">Matches became accepted intros</p>
                <p className="mt-6 text-[14px] text-paper/60">When the reason is clear, people say yes.</p>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="product" className="scroll-mt-20 bg-paper-2">
          <div className="wrap section">
            <SectionHead eyebrow="How it works" title={<>Two sentences in. <em>One good introduction</em> out.</>} className="max-w-[24ch]" />
            <ol className="mt-14 grid gap-4 lg:grid-cols-3">
              {steps.map((s, i) => (
                <li key={s.n} className={['card flex flex-col p-6 lg:p-8', i === 1 ? 'lg:translate-y-8' : '', i === 2 ? 'lg:translate-y-16' : ''].join(' ')}>
                  <span className="font-mono text-[12px] tracking-[0.08em] text-ink-muted">{s.n}</span>
                  <h3 className="h3 mt-10">{s.title}</h3>
                  <p className="mt-4 text-[15px] text-ink-muted">{s.body}</p>
                </li>
              ))}
            </ol>
            <div className="mt-24 grid gap-4 lg:grid-cols-2">
              <div className="card p-6 lg:p-8">
                <p className="eyebrow">A Dream</p>
                <p className="mt-3 text-[17px] text-ink-2">I'm trying to get my first 10 paying customers for a scheduling tool for dental offices and I don't know anyone in dental.</p>
              </div>
              <div className="card p-6 lg:p-8">
                <p className="eyebrow">A Give, three seats away</p>
                <p className="mt-3 text-[17px] text-ink-2">I ran ops at a 40-location dental group for six years and will make intros to three office managers.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Two doors */}
        <section className="bg-paper">
          <div className="wrap section">
            <SectionHead eyebrow="Two doors" title={<>Which side of the <em>room</em> are you on?</>} />
            <div className="mt-12 grid gap-4 md:grid-cols-2">
              <div className="card card-lg flex flex-col p-7 lg:p-10">
                <p className="eyebrow">For organizers</p>
                <h3 className="h3 mt-4 text-[30px]">I'm hosting</h3>
                <ul className="mt-6 flex flex-col gap-3 text-[15px] text-ink-2">
                  {['Send one link. Guests sign up in three minutes.', 'Review every match and the reason before anyone is introduced.', 'Your logo and color on the invite and onboarding.', 'A results report you can show your sponsors.'].map((t) => (
                    <li key={t} className="flex gap-3 border-t border-line pt-3">
                      <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-ink" />
                      {t}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-10">
                  <Link to="/org/events/new" className="btn btn-ink" data-testid="button-door-host">Set up your event</Link>
                </div>
              </div>
              <div className="card card-lg flex flex-col bg-paper-2 p-7 lg:p-10">
                <p className="eyebrow">For guests</p>
                <h3 className="h3 mt-4 text-[30px]">I was invited</h3>
                <ul className="mt-6 flex flex-col gap-3 text-[15px] text-ink-2">
                  {['Write what you want right now, and what you can offer.', 'See who in the room can help, and why.', 'Get introductions by text. The first message is already written.', 'No app to download. No password.'].map((t) => (
                    <li key={t} className="flex gap-3 border-t border-line pt-3">
                      <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-ink" />
                      {t}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-10">
                  <Link to="/i/long-table" className="btn btn-outline" data-testid="button-door-invite">Open my invite</Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section className="dot-grid border-y border-line bg-paper-2">
          <div className="wrap section">
            <SectionHead eyebrow="Pricing" title={<>Priced per room, <em>not per head.</em></>} />
            <div className="mt-12 grid gap-4 md:grid-cols-2">
              {plans.map((p) => (
                <div key={p.id} className="card card-lg flex flex-col p-7 lg:p-10" data-testid={`card-plan-${p.id}`}>
                  <p className="eyebrow">{p.name}</p>
                  <p className="mt-5 flex items-baseline gap-2">
                    <span className="font-display text-[56px] leading-none tracking-[-0.03em] text-ink">{p.price}</span>
                    <span className="text-[15px] text-ink-muted">{p.cadence}</span>
                  </p>
                  <p className="mt-5 max-w-[40ch] text-[16px] text-ink-2">{p.line}</p>
                  <div className="mt-auto flex flex-wrap items-center gap-4 pt-10">
                    <Link to="/org/events/new" className="btn btn-ink">{p.cta}</Link>
                    <Link to="/pricing" className="tlink text-[14px]">Compare plans</Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="bg-paper">
          <div className="wrap section grid gap-12 lg:grid-cols-[1fr_1.5fr]">
            <SectionHead eyebrow="Questions" title={<>Things hosts <em>ask first.</em></>} />
            <FaqList />
          </div>
        </section>
      </Page>
    </MarketingShell>
  );
}

export function FaqList() {
  return (
    <div className="border-t border-line">
      {faqs.map((f, i) => (
        <details key={f.q} className="group border-b border-line" data-testid={`faq-${i}`}>
          <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-6 py-5 text-[17px] font-medium text-ink transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
            {f.q}
            <Plus size={18} className="shrink-0 text-ink-muted group-open:rotate-45" />
          </summary>
          <p className="max-w-[60ch] pb-6 text-[15px] text-ink-muted">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
