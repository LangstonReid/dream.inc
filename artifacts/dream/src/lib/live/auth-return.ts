import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthFlowError, safeAuthNext } from './auth-flow';

type ReturnBase = {next: string | null; recovery: boolean};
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
  const common = {next:safeAuthNext(url.searchParams.get('next')), recovery:get('type') === 'recovery' || url.searchParams.get('flow') === 'recovery'};
  const clean = new URLSearchParams();
  if (common.next) clean.set('next', common.next);
  replace(`${prefix}auth/callback${clean.size ? `?${clean}` : ''}`);
  if (get('error') || get('error_code')) return {...common,kind:'error',code:get('error_code') ?? 'invalid_link'};
  const accessToken = get('access_token'), refreshToken = get('refresh_token');
  if (accessToken && refreshToken) return {...common,kind:'tokens',accessToken,refreshToken};
  const code = get('code');
  if (code) return {...common,kind:'code',code};
  const tokenHash = get('token_hash'), type = get('type');
  if (tokenHash && ['signup','email','recovery','invite','email_change'].includes(type ?? ''))
    return {...common,kind:'otp',tokenHash,type:type as 'signup'|'email'|'recovery'|'invite'|'email_change'};
  return {...common,kind:'missing'};
}

export async function completeAuthReturn(client: SupabaseClient, input: AuthReturn | null) {
  if (!input || input.kind === 'missing') throw new AuthFlowError('invalid_link');
  if (input.kind === 'error') throw new AuthFlowError(input.code);
  const result = input.kind === 'tokens'
    ? await client.auth.setSession({access_token:input.accessToken, refresh_token:input.refreshToken})
    : input.kind === 'code' ? await client.auth.exchangeCodeForSession(input.code)
      : await client.auth.verifyOtp({token_hash:input.tokenHash, type:input.type});
  if (result.error) throw result.error;
  if (!result.data.session) throw new AuthFlowError('invalid_link');
  const verified = await client.auth.getUser();
  if (verified.error) throw verified.error;
  if (!verified.data.user?.email_confirmed_at) throw new AuthFlowError('confirmation_missing');
  return {user:verified.data.user, next:input.next, recovery:input.recovery};
}
