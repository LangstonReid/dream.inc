/** Public marketing pages never need account or community data to render. */
export function isPublicMarketingPath(pathname: string, base = '/'): boolean {
  const root = base.replace(/\/+$/, '');
  const path = pathname.replace(/\/+$/, '') || '/';
  return path === (root || '/') || path === `${root}/pricing`;
}
