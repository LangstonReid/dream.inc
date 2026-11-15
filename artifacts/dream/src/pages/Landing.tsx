import { Link } from 'react-router-dom';
import { ArrowRight, Plus } from 'lucide-react';
import { MarketingShell } from '@/components/marketing-shell';
import { Avatar, BrowserFrame, Eyebrow, Page, SectionHead } from '@/components/dream';
import { faqs, plans, steps } from '@/data/content';
import { matches } from '@/data/matches';
import { peopleById } from '@/data/people';

const ORGANIZATION_OUTCOMES = {
  wordmarks: [
    { text: 'USC USG', style: { fontFamily: 'Inter, sans-serif', fontWeight: 800, letterSpacing: '0.08em', fontSize: '22px' } },
    { text: 'Iovine and Young Academy', style: { fontFamily: '"Archivo Narrow", Inter, sans-serif', fontWeight: 500, letterSpacing: '-0.01em', fontSize: '18px' } },
    { text: 'a16z Tech Week', style: { fontFamily: 'Inter, sans-serif', fontWeight: 600, letterSpacing: 'normal', fontSize: '22px' } },
    { text: 'Venture Capital Academy', style: { fontFamily: 'Georgia, serif', fontWeight: 400, fontVariant: 'small-caps', letterSpacing: '0.06em', fontSize: '18px' } },
    { text: 'EF', style: { fontFamily: 'Georgia, serif', fontWeight: 400, fontStyle: 'italic', fontSize: '32px' } },
    { text: 'Founder Space', style: { fontFamily: 'Inter, sans-serif', fontWeight: 500, fontSize: '22px' } },
  ],
  examples: [
    { label: 'A 150-PERSON FOUNDER DINNER', optIn: 118, matches: 41, accepted: 37 },
    { label: 'A 400-PERSON CONFERENCE DAY', optIn: 290, matches: 112, accepted: 96 },
  ],
  footer: 'Illustrative. Based on expected opt-in and acceptance rates.',
  summary: {
    figure: '9 in 10',
    label: 'MATCHES BECOME ACCEPTED INTROS',
    benefits: ['A list of who met whom, and why', 'Attendee feedback tied to real introductions', 'A reason for people to come back next time'],
  },
} as const;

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
                <Link to="/join" className="btn btn-outline" data-testid="button-hero-join">
                  Join with a link
                </Link>
              </div>
              <p className="caption mt-6">Built for dinners, cohorts, and alumni networks.</p>
            </div>
            <BrowserFrame>
              <HeroMatch />
            </BrowserFrame>
          </div>
        </section>

        {/* Builders' introduction */}
        <section className="border-b border-line bg-paper" aria-labelledby="builders-video-title">
          <div className="wrap section">
            <div className="mx-auto mb-8 max-w-[650px] text-center sm:mb-10">
              <Eyebrow>From the builders</Eyebrow>
              <h2 id="builders-video-title" className="h2 mt-4">Why we’re building <em>Dream.</em></h2>
              <p className="mt-4 text-[17px] leading-relaxed text-ink-2">
                Meet the people behind Dream. Hear what we’re building, why it matters, and how we want to help communities connect.
              </p>
            </div>
            <div className="mx-auto max-w-[1152px] overflow-hidden rounded-[24px] border border-line bg-black shadow-xl sm:rounded-[32px]">
              <iframe
                className="aspect-video w-full border-0"
                width="1152"
                height="648"
                src="https://www.youtube-nocookie.com/embed/NAiNaDbid10?rel=0&playsinline=1"
                title="The people behind Dream: our purpose and the platform"
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
            <p className="mt-5 text-center text-[13px] text-ink-muted">
              Watch here or{' '}
              <a className="tlink" href="https://www.youtube.com/watch?v=NAiNaDbid10" target="_blank" rel="noopener noreferrer">open on YouTube</a>.
            </p>
          </div>
        </section>

        {/* Logos */}
        <section className="border-b border-line bg-paper">
          <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo+Narrow:wght@500&family=Inter:wght@800&display=swap" />
          <div className="wrap py-10">
            <p className="eyebrow text-center tracking-[0.14em]">PLANNED PILOTS</p>
            <ul className="mt-6 grid grid-cols-2 items-baseline gap-x-6 gap-y-6 min-[480px]:grid-cols-3 xl:flex xl:justify-between xl:gap-x-12">
              {ORGANIZATION_OUTCOMES.wordmarks.map((wordmark) => (
                <li key={wordmark.text} className="select-none text-center leading-tight text-ink opacity-[0.58] transition-opacity duration-[250ms] hover:opacity-100 xl:shrink-0 xl:whitespace-nowrap" style={wordmark.style}>
                  {wordmark.text}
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
                <p className="eyebrow text-paper/60">WHAT AN ORGANIZATION GETS</p>
                <h2 className="h2 mt-4 !text-paper">
                  Networking is random. <em>Matching isn't.</em>
                </h2>
              </div>
              <p className="max-w-[48ch] text-[17px] text-paper/75 lg:justify-self-end">
                At most events, people meet whoever is standing near the bar. When the room knows what everyone needs, the organizer gets a measurable result instead of a hope.
              </p>
            </div>
            <div className="mt-14 grid gap-4 md:grid-cols-3">
              {ORGANIZATION_OUTCOMES.examples.map((example) => (
                <div key={example.label} className="min-w-0 border border-paper/15 p-6 lg:p-8">
                  <p className="eyebrow text-paper/60">{example.label}</p>
                  <div className="mt-6 grid grid-cols-3 gap-3">
                    {[
                      [example.optIn, 'OPT IN'],
                      [example.matches, 'MATCHES'],
                      [example.accepted, 'INTROS ACCEPTED'],
                    ].map(([n, l]) => (
                      <div key={l as string}>
                        <p className="font-display text-[44px] leading-none tracking-[-0.03em] lg:text-[56px]">{n}</p>
                        <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.08em] text-paper/60">{l}</p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-6 text-[14px] text-paper/60">{ORGANIZATION_OUTCOMES.footer}</p>
                </div>
              ))}
              <div className="min-w-0 border border-paper/15 bg-paper/[0.04] p-6 lg:p-8">
                <p className="eyebrow text-paper/60">WHAT THE ORGANIZER WALKS AWAY WITH</p>
                <p className="mt-6 font-display text-[56px] leading-none tracking-[-0.03em]">{ORGANIZATION_OUTCOMES.summary.figure}</p>
                <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.08em] text-paper/60">{ORGANIZATION_OUTCOMES.summary.label}</p>
                <ul className="mt-6 space-y-2 text-[14px] text-paper/75">
                  {ORGANIZATION_OUTCOMES.summary.benefits.map(benefit=><li key={benefit} className="flex items-start gap-2"><span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8fa89c]" />{benefit}</li>)}
                </ul>
                <p className="mt-4 text-[12px] text-paper/60">Illustrative.</p>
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
                  <Link to="/join" className="btn btn-outline" data-testid="button-door-invite">Open my invite</Link>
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
