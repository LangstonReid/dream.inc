export function isDemoPath(pathname: string, base = '/'): boolean {
  const prefix = `${base.replace(/\/?$/, '/')}demo`;
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}
const base = import.meta.env?.BASE_URL ?? '/';
export const demoMode = typeof window !== 'undefined' && isDemoPath(window.location.pathname, base);
export const demoBase = `${base.replace(/\/?$/, '/')}demo`;
