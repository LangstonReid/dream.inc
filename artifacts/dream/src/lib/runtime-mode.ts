export function isDemoPath(pathname: string, base = '/'): boolean {
  const prefix = `${base.replace(/\/?$/, '/')}demo`;
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}
const base = import.meta.env?.BASE_URL ?? '/';
export const demoMode = typeof window !== 'undefined' && isDemoPath(window.location.pathname, base);
const rootDemoBase = `${base.replace(/\/?$/, '/')}demo`;
export const demoPackId: 'default' | 'coliving' = typeof window !== 'undefined'
  && (window.location.pathname === `${rootDemoBase}/coliving` || window.location.pathname.startsWith(`${rootDemoBase}/coliving/`))
  ? 'coliving' : 'default';
export const colivingDemo = demoMode && demoPackId === 'coliving';
export const demoBase = colivingDemo ? `${rootDemoBase}/coliving` : rootDemoBase;
export const DEMO_START_PATH = colivingDemo ? '/org/events/e1?tab=people' : '/org/events/e2?tab=people';
export const DEMO_ADMIN_ENABLED = false;
