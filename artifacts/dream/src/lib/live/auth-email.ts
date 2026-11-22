import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthFlowError, normalizedEmail, type AuthEmailFlow } from './auth-flow';

type EmailAuth = Pick<SupabaseClient['auth'], 'signUp' | 'signInWithOtp' | 'verifyOtp' | 'getUser'>;
type EmailTarget = { email: string; redirectTo: string };
export type EmailVerificationType = 'signup' | 'email';
export type SignupEmailResult = { session: Awaited<ReturnType<EmailAuth['signUp']>>['data']['session']; verificationType: EmailVerificationType };

/** Reuse an existing account; this request must never create one implicitly. */
export async function requestAccountEmail(auth: EmailAuth, target: EmailTarget) {
  const result = await auth.signInWithOtp({
    email: normalizedEmail(target.email),
    options: { shouldCreateUser: false, emailRedirectTo: target.redirectTo },
  });
  if (result.error) throw result.error;
}

export async function requestAuthFlowEmail(
  auth: Pick<SupabaseClient['auth'],'resend'|'resetPasswordForEmail'|'signInWithOtp'>,
  input: EmailTarget & {flow:AuthEmailFlow;currentEmail?:string},
) {
  const address=normalizedEmail(input.email);
  if(input.flow==='signin'||input.flow==='invite'){
    // An invite fallback can re-open an existing invited account, never create one.
    const result=await auth.signInWithOtp({email:address,options:{shouldCreateUser:false,emailRedirectTo:input.redirectTo}});
    if(result.error)throw result.error;
    return;
  }
  const result=input.flow==='recovery'
    ? await auth.resetPasswordForEmail(address,{redirectTo:input.redirectTo})
    : await auth.resend({type:input.flow,email:input.flow==='email_change'?(input.currentEmail||address):address,
      options:{emailRedirectTo:input.redirectTo}});
  if(result.error)throw result.error;
}

/**
 * Supabase can return a neutral, identity-less user for a duplicate signup.
 * That response does not send confirmation. Send a normal access email instead,
 * without changing the existing password or exposing account existence in the UI.
 */
export async function signupWithEmail(auth: EmailAuth, input: EmailTarget & {
  password: string; firstName: string; lastName: string; inviteEventKey?:string;
}): Promise<SignupEmailResult> {
  const result = await auth.signUp({
    email: normalizedEmail(input.email), password: input.password,
    options: {
      data: { firstName: input.firstName.trim(), lastName: input.lastName.trim(),
        ...(input.inviteEventKey&&/^[a-z0-9][a-z0-9-]{0,99}$/i.test(input.inviteEventKey)?{invite_event_key:input.inviteEventKey}:{}) },
      emailRedirectTo: input.redirectTo,
    },
  });
  if (result.error) {
    if (result.error.code !== 'user_already_exists' && result.error.code !== 'email_exists') throw result.error;
    await requestAccountEmail(auth, input);
    return {session:null,verificationType:'email'};
  }
  if (!result.data.session && result.data.user?.identities?.length === 0) {
    await requestAccountEmail(auth, input);
    return {session:null,verificationType:'email'};
  }
  return {session:result.data.session,verificationType:'signup'};
}

/** Supabase verifies email ownership; a locally entered code is never sufficient. */
export async function verifyAccountEmailCode(auth: EmailAuth, email: string, code: string, type:EmailVerificationType='email') {
  const token = code.trim();
  if (!/^\d{6,10}$/.test(token)) throw new AuthFlowError('invalid_email_code');
  const result = await auth.verifyOtp({ email: normalizedEmail(email), token, type });
  if (result.error) throw result.error;
  if (!result.data.session) throw new AuthFlowError('invalid_link');
  const verified = await auth.getUser();
  if (verified.error) throw verified.error;
  if (!verified.data.user?.email_confirmed_at) throw new AuthFlowError('confirmation_missing');
  if (verified.data.user.id !== result.data.session.user.id) throw new AuthFlowError('account_loading');
  return verified.data.user;
}
