import { prefersReducedMotion } from './motion';

export const NAV_OFFSET = 88;

/** Scoped smooth scroll for in-page links. Never changes the global html scroll style. */
export function scrollToId(id: string, opts: { updateHash?: boolean; focus?: boolean } = {}) {
  const el = document.getElementById(id);
  if (!el) return false;
  const top = el.getBoundingClientRect().top + window.scrollY - NAV_OFFSET;
  window.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  if (opts.updateHash !== false) history.pushState(null, '', `#${id}`);
  if (opts.focus !== false) {
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  }
  return true;
}
