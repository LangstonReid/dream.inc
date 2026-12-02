import { MarketingNav } from '@/components/marketing-nav';
import { landingEvent } from '@/lib/landing-analytics';
import { scrollToId } from '@/hooks/landing/scroll';

export function LandingNav() {
  return (
    <MarketingNav testId="landing-nav" productHref="#how"
      onNavigate={label => landingEvent('cta_click', { label, location: 'nav' })}
      onProductClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        // Let the inline mobile menu close before measuring the section.
        requestAnimationFrame(() => scrollToId('how'));
      }}
    />
  );
}
