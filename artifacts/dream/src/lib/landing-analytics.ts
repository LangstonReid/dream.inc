/**
 * Provider-neutral landing events. A consent-aware analytics adapter can listen
 * to dream:landing-event. This module never sends personal data or network
 * requests and does not install or configure a tracking provider.
 */
const eventProperties: Record<string, readonly string[]> = {
  cta_click: ['label', 'location'],
  howitworks_step_view: ['step'],
  howitworks_dot_click: ['step'],
  statement_complete: [],
  pricing_fit_select: ['option'],
  video_play: [],
  faq_open: ['id'],
  quote_nav: ['direction', 'index'],
};

export function landingEvent(
  name: string,
  properties: Record<string, string | number | boolean> = {},
): void {
  if (typeof window === 'undefined') return;
  const allowed = eventProperties[name];
  if (!allowed) {
    console.warn(`Unknown landing event: ${name}`);
    return;
  }
  const data = Object.fromEntries(Object.entries(properties).filter(
    ([key, value]) => allowed.includes(key) &&
      ['string', 'number', 'boolean'].includes(typeof value),
  ));
  window.dispatchEvent(new CustomEvent('dream:landing-event', {
    detail: { name, properties: data },
  }));
}
