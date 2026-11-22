import type { SupabaseClient } from '@supabase/supabase-js';
import { AUTH_EMAIL_FLOWS, AuthFlowError, authEmailAddress, authEmailType, safeAuthNext, type AuthEmailFlow } from './auth-flow';

type ReturnBase = {
  next: string | null; recovery: boolean; flow:AuthEmailFlow; create:boolean; email:string; currentEmail:string;
};
export type AuthReturn = ReturnBase & (
  {kind:'tokens'; accessToken:string; refreshToken:string}
  | {kind:'code'; code:string}
  | {kind:'otp'; tokenHash:string; type:'signup'|'email'|'recovery'|'invite'|'email_change'}
  | {kind:'error'; code:string}
  | {kind:'missing'}
);

/** Read once before the SDK starts, and remove credentials before async work. */
export function captureAuthReturn(href: string, base: string, replace: (path:string)=>void): AuthReturn | null {
  const url = new URL(href), prefix = base.replace(/\/?$/, '/');
  if (![prefix, `${prefix}signin`, `${prefix}auth/callback`].includes(url.pathname)) return null;
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const hasCredentials = ['access_token','refresh_token','code','token_hash','error','error_code'].some(key => url.searchParams.has(key) || hash.has(key));
  if (!hasCredentials && url.pathname !== `${prefix}auth/callback`) return null;
  const get = (key:string) => hash.get(key) ?? url.searchParams.get(key);
  const type=get('type');
  const typedFlow=type==='magiclink'?'signin':AUTH_EMAIL_FLOWS.find(flow=>authEmailType[flow]===type);
  const hintedFlow=AUTH_EMAIL_FLOWS.find(flow=>flow===get('flow'));
  const next=safeAuthNext(url.searchParams.get('next'));
  const flow=typedFlow??hintedFlow??(next?.startsWith('/onboard')?'signup':'signin');
  const common:ReturnBase={next,flow,recovery:flow==='recovery',create:flow==='recovery'&&url.searchParams.get('intent')==='create',
    email:authEmailAddress(get('email')),currentEmail:authEmailAddress(get('current_email'))};
  const clean = new URLSearchParams();
  if (common.next) clean.set('next', common.next);
  if (hintedFlow || (typedFlow && !get('access_token'))) clean.set('flow',flow);
  if (common.create)clean.set('intent','create');
  replace(`${prefix}auth/callback${clean.size ? `?${clean}` : ''}`);
  if (get('error') || get('error_code')) return {...common,kind:'error',code:get('error_code') ?? 'invalid_link'};
  const accessToken = get('access_token'), refreshToken = get('refresh_token');
  if (accessToken && refreshToken) return {...common,kind:'tokens',accessToken,refreshToken};
  const code = get('code');
  if (code) return {...common,kind:'code',code};
  const tokenHash = get('token_hash');
  if (tokenHash && typedFlow)
    return {...common,kind:'otp',tokenHash,type:authEmailType[typedFlow]};
  return {...common,kind:'missing'};
}

/** Call only from an explicit link-button press or code submission. */
export async function completeAuthReturn(client: SupabaseClient, input: AuthReturn, fallback?: {email:string;code:string}) {
  if (!fallback && input.kind === 'error') throw new AuthFlowError(input.code);
  if (!fallback && input.kind === 'missing') throw new AuthFlowError('invalid_link');
  const result = fallback
    ? await client.auth.verifyOtp({email:authEmailAddress(fallback.email),token:fallback.code,type:authEmailType[input.flow]})
    : input.kind === 'tokens'
    ? await client.auth.setSession({access_token:input.accessToken, refresh_token:input.refreshToken})
    : input.kind === 'code' ? await client.auth.exchangeCodeForSession(input.code)
      : input.kind === 'otp' ? await client.auth.verifyOtp({token_hash:input.tokenHash,type:input.type}) : null;
  if(!result)throw new AuthFlowError('invalid_link');
  if (result.error) throw result.error;
  // Secure email change can require a second inbox. The first successful
  // confirmation returns no session and must not trigger a replacement.
  if (!result.data.session && input.flow==='email_change') return null;
  if (!result.data.session) throw new AuthFlowError('invalid_link');
  // The verification response already establishes the session. Do not
  // make another network request that could fail after spending the link.
  const user=result.data.session.user;
  if (!user.email_confirmed_at) throw new AuthFlowError('confirmation_missing');
  return {user, next:input.next, recovery:input.recovery};
}
