import { useEffect } from 'react';
import { Plus } from 'lucide-react';
import { faqs } from '@/data/content';
import { LandingNav } from '@/components/landing/LandingNav';
import {
  Faq, FinalCta, Founders, FromOrganizer, HowItWorks, Hero, LandingFooter, LogoStrip, PreviewNotice, Pricing, Statement, WhyItMatters,
} from '@/sections/landing/Sections';
import '@/styles/tokens.css';
import '@/styles/landing.css';
import '@/styles/landing-visuals.css';

export default function Landing() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Dream: match the people in your community';
    return () => { document.title = previousTitle; };
  }, []);
  return (
    <div className="lp" data-testid="page-landing">
      <a href="#main" className="lp-skip">Skip to content</a>
      <PreviewNotice />
      <LandingNav />
      <main id="main">
        <Hero />
        <Statement />
        <LogoStrip />
        <WhyItMatters />
        <HowItWorks />
        <FromOrganizer />
        <Pricing />
        <Founders />
        <Faq />
        <FinalCta />
      </main>
      <LandingFooter />
    </div>
  );
}

// Retained unchanged: the /pricing page imports this list.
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
