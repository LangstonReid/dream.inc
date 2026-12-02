import { useEffect } from 'react';
import { SEO, SITE_URL } from '@/content/landing';

type Restore = () => void;

function setMeta(attr: 'name' | 'property', key: string, value: string): Restore {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  const created = !el;
  const prev = el?.getAttribute('content') ?? null;
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute('content', value);
  const node = el;
  return () => { if (created) node.remove(); else if (prev !== null) node.setAttribute('content', prev); };
}

function setCanonical(href: string): Restore {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  const created = !el;
  const prev = el?.getAttribute('href') ?? null;
  if (!el) { el = document.createElement('link'); el.rel = 'canonical'; document.head.appendChild(el); }
  el.setAttribute('href', href);
  const node = el;
  return () => { if (created) node.remove(); else if (prev !== null) node.setAttribute('href', prev); };
}

/** Landing-only metadata, applied on mount and fully restored on unmount. No OG image until one is supplied. */
export function useLandingMeta() {
  useEffect(() => {
    const prevTitle = document.title;
    document.title = SEO.title;
    const restores = [
      setMeta('name', 'description', SEO.description),
      setMeta('property', 'og:title', SEO.title),
      setMeta('property', 'og:description', SEO.description),
      setMeta('property', 'og:type', 'website'),
      setMeta('property', 'og:url', SITE_URL),
      setMeta('name', 'twitter:title', SEO.title),
      setMeta('name', 'twitter:description', SEO.description),
      setCanonical(SITE_URL),
    ];
    return () => { document.title = prevTitle; restores.reverse().forEach((r) => r()); };
  }, []);
}
