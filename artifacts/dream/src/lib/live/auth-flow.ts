/** Only application destinations, never another origin or another auth page. */
export function safeAuthNext(value: string | null | undefined): string | null {
  if (!value || value.length > 2048 || !value.startsWith('/') || value.startsWith('//')) return null;
  try {
    const decoded = decodeURIComponent(value);
    if (/[\u0000-\u0020\\]/.test(decoded) || decoded.startsWith('//') || /%(?:2f|5c)/i.test(decoded)) return null;
    if (decoded.split('?')[0].split('/').some(part => part === '..' || part === '.')) return null;
    const url = new URL(value, 'https://auth.invalid');
    if (url.origin !== 'https://auth.invalid' || url.hash) return null;
    if (!/^\/(?:org(?:\/(?:analytics|events(?:\/[A-Za-z0-9_-]+)?))?|onboard|profile|settings|home|join|(?:matches|messages)(?:\/[A-Za-z0-9_-]+)?|i\/[A-Za-z0-9_-]+)$/.test(url.pathname)) return null;
    const keys = url.pathname === '/onboard' ? ['e', 'resume']
      : url.pathname.startsWith('/org/events/') ? ['tab']
      : url.pathname.startsWith('/i/') ? ['welcome'] : [];
    for (const [key, entry] of url.searchParams) {
      if (!keys.includes(key) || !/^[A-Za-z0-9_-]{1,200}$/.test(entry) || url.searchParams.getAll(key).length !== 1) return null;
    }
    return url.pathname + url.search;
  } catch { return null; }
}

export type AuthEmailFlow = 'recovery' | 'signup' | 'signin' | 'email_change' | 'invite';
export const AUTH_EMAIL_FLOWS: readonly AuthEmailFlow[] = ['recovery','signup','signin','email_change','invite'];
export const authEmailType = {recovery:'recovery',signup:'signup',signin:'email',email_change:'email_change',invite:'invite'} as const;
export const authEmailButton = {recovery:'Reset my password',signup:'Confirm my email',signin:'Sign me in',email_change:'Confirm my email',invite:'Accept my invitation'} as const;

export function authCallbackUrl(origin: string, base: string, next?: string | null, flow?: AuthEmailFlow, create = false): string {
  const url = new URL(`${base.replace(/\/?$/, '/')}auth/callback`, origin);
  const target = safeAuthNext(next);
  if (target) url.searchParams.set('next', target);
  if (flow) url.searchParams.set('flow', flow);
  if (flow==='recovery' && create) url.searchParams.set('intent', 'create');
  return url.toString();
}

export function normalizedEmail(email: string): string { return email.trim().toLowerCase(); }
export function authEmailAddress(value: string | null | undefined): string {
  const address=normalizedEmail(value??'');
  return address.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)?address:'';
}
export function authErrorCode(error: unknown): string {
  return error && typeof error === 'object' && 'code' in error ? String(error.code??'') : '';
}
export function authRateLimited(error: unknown): boolean {
  return ['over_email_send_rate_limit','over_request_rate_limit'].includes(authErrorCode(error))
    || (!!error&&typeof error==='object'&&'status' in error&&error.status===429);
}
export function authLinkExpired(error:unknown):boolean {
  return ['otp_expired','access_denied','invalid_link','flow_state_not_found','flow_state_expired','bad_code_verifier','pkce_verifier_missing'].includes(authErrorCode(error));
}

/** A real account page must never silently become a browser-only demo. */
export function accountServiceUnavailable(pathname:string, configured:boolean, demo:boolean):boolean {
  return !configured&&!demo&&/^\/(?:signin|auth|i|onboard|org|home|matches|messages|profile|settings)(?:\/|$)/.test(pathname);
}

export function authMessage(error: unknown): string {
  const code = authErrorCode(error);
  switch (code) {
    case 'email_address_invalid': return 'Check your email address and try again.';
    case 'invalid_email_code': return 'Enter the numeric code from your latest Dream email.';
    case 'email_not_confirmed': return 'Confirm your email before signing in. You can request another confirmation below.';
    case 'invalid_credentials': return 'That email and password did not match. Try again or reset your password.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Too many requests. Wait a few minutes before trying again.';
    case 'email_address_not_authorized':
    case 'email_provider_disabled': return 'Account email is not available for this address yet. Contact hello@dream.inc for help.';
    case 'unexpected_failure':
    case 'email_delivery_failed': return 'We could not send the account email. Please try again later or contact hello@dream.inc.';
    case 'user_already_exists': return 'If you already have an account, sign in or reset your password instead.';
    case 'weak_password': return 'Choose a stronger password with at least 8 characters.';
    case 'same_password': return 'Choose a password different from your current one.';
    case 'otp_expired':
    case 'access_denied':
    case 'invalid_link': return 'That link has already been used or has expired.';
    case 'flow_state_not_found':
    case 'flow_state_expired':
    case 'bad_code_verifier':
    case 'pkce_verifier_missing': return 'This link could not be completed in this browser. Open it where you requested it, or request a new link here.';
    case 'confirmation_missing': return 'Your email has not been confirmed. Request another confirmation before continuing.';
    case 'account_loading': return 'Your account could not finish loading. Your answers are safe; please try again.';
    default: return 'We could not complete this account request. Check your connection and try again. If it continues, contact hello@dream.inc.';
  }
}

export class AuthFlowError extends Error {
  constructor(public code: string) { super(authMessage({code})); this.name = 'AuthFlowError'; }
}

const INTENT = 'dream-auth-intent-v1';
const COOLDOWN = 'dream-auth-email-until-v1';
const RECOVERY = 'dream-auth-recovery-v1';
export function rememberAuthIntent(email: string, next: string | null) {
  try { localStorage.setItem(INTENT, JSON.stringify({email:normalizedEmail(email), next:safeAuthNext(next), at:Date.now()})); } catch { /* No passwords or profile text are stored here. */ }
}
export function pendingAuthIntent(email: string): {next:string|null} | null {
  try {
    const intent = JSON.parse(localStorage.getItem(INTENT) ?? 'null');
    if (!intent || normalizedEmail(email) !== intent.email || !Number.isFinite(intent.at) || Date.now() - intent.at > 48 * 3600e3 || intent.at > Date.now()) return null;
    return {next:safeAuthNext(intent.next)};
  } catch { return null; }
}
export function pendingAuthNext(email:string):string|null { return pendingAuthIntent(email)?.next??null; }
export function recentAuthEmail():string {
  try{
    const email=authEmailAddress(JSON.parse(localStorage.getItem(INTENT)??'null')?.email);
    return email&&pendingAuthIntent(email)?email:'';
  }catch{return '';}
}
export function clearAuthIntent(email: string) {
  try {
    const intent = JSON.parse(localStorage.getItem(INTENT) ?? 'null');
    if (intent?.email === normalizedEmail(email)) localStorage.removeItem(INTENT);
  } catch { /* Storage may be unavailable. */ }
}
export function recordAuthEmailRequest(): number {
  const until = Date.now() + 60_000;
  try { localStorage.setItem(COOLDOWN, String(until)); } catch { /* UI also keeps its own deadline. */ }
  return until;
}
export function authEmailDeadline(): number {
  try {
    const until = Number(localStorage.getItem(COOLDOWN));
    return Number.isFinite(until) ? Math.min(until, Date.now() + 60_000) : 0;
  } catch { return 0; }
}
/** Store only a digest of the original credential, never the link or code. */
export async function claimAuthReplacement(credential:string):Promise<boolean> {
  if(!credential)return true;
  try{
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(credential));
    const digest=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
    const key='dream-auth-last-replacement-v1';
    const recent=JSON.parse(localStorage.getItem(key)??'[]') as {digest:string;at:number}[];
    const now=Date.now();
    const valid=(Array.isArray(recent)?recent:[]).filter(row=>row&&now-row.at>=0&&now-row.at<48*3600_000);
    if(valid.some(row=>row.digest===digest))return false;
    localStorage.setItem(key,JSON.stringify([...valid.slice(-11),{digest,at:now}]));
  }catch{ /* The current view and the provider still enforce their limits. */ }
  return true;
}
// A short-lived UI context, not a replacement for Supabase authorization.
export function allowPasswordRecovery(userId: string) {
  try { sessionStorage.setItem(RECOVERY, JSON.stringify({userId, until:Date.now() + 15 * 60_000})); }
  catch { throw new AuthFlowError('invalid_link'); }
}
export function hasPasswordRecovery(userId: string | null | undefined): boolean {
  try {
    const grant = JSON.parse(sessionStorage.getItem(RECOVERY) ?? 'null');
    return !!userId && grant?.userId === userId && grant.until > Date.now() && grant.until <= Date.now() + 15 * 60_000;
  } catch { return false; }
}
export function clearPasswordRecovery() { try { sessionStorage.removeItem(RECOVERY); } catch { /* Nothing to clear. */ } }

export function accountDestination(
  state: {capture?: {ownedEventIds: string[];managedEventIds?:string[]}; attendee: {accounts: Record<string, {memberships: unknown[]}>}},
  userId: string, requested?: string | null,
): string {
  return safeAuthNext(requested) ?? ((state.capture?.ownedEventIds.length||state.capture?.managedEventIds?.length) ? '/org'
    : state.attendee.accounts[userId]?.memberships.length ? '/matches' : '/org/events/new');
}
