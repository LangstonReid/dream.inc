import { useState } from 'react';
import { Link } from 'react-router-dom';
import { requireSupabase } from '@/lib/live/client';
import { authCallbackUrl, authMessage, normalizedEmail, rememberAuthIntent } from '@/lib/live/auth-flow';
import { useAuthEmailCooldown } from '@/lib/live/use-auth-email-cooldown';

export function ConfirmationPanel({email,next,onChangeEmail}: {email:string;next:string|null;onChangeEmail?:()=>void}) {
  const cooldown=useAuthEmailCooldown();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [requested,setRequested] = useState(false);
  const remaining=cooldown.remaining;
  async function resend() {
    if (busy || remaining || cooldown.blocked()) return;
    setBusy(true);setError('');
    try {
      rememberAuthIntent(email,next);
      const result=await requireSupabase().auth.resend({type:'signup',email:normalizedEmail(email),options:{
        emailRedirectTo:authCallbackUrl(window.location.origin,import.meta.env.BASE_URL,next),
      }});
      if(result.error)throw result.error;
      cooldown.requested();setRequested(true);
    } catch(error){setError(authMessage(error));}
    finally{setBusy(false);}
  }
  const signin=`/signin${next?`?next=${encodeURIComponent(next)}`:''}`;
  return <section className="card-flat p-5" aria-label="Email confirmation">
    <h2 className="h3 text-2xl">Check your email</h2>
    <p className="mt-3 text-[15px]">If confirmation is needed for <strong className="break-all">{email}</strong>, look for an account-confirmation email. Check your spam folder too.</p>
    <p className="mt-3 text-[14px] text-ink-muted">Open the confirmation link to return here and continue. Already confirmed or already have an account? Sign in below.</p>
    {requested&&<p className="mt-3 text-sm" role="status">Confirmation requested. Check your inbox; a request does not guarantee delivery.</p>}
    {error&&<p className="mt-3 text-sm text-red-800" role="alert">{error}</p>}
    <div className="mt-5 flex flex-col gap-3">
      <Link to={signin} className="btn btn-accent" data-testid="link-confirmation-signin">Continue to sign in</Link>
      <button type="button" className="btn btn-outline" onClick={()=>void resend()} disabled={busy||remaining>0} data-testid="button-resend-confirmation">
        {busy?'Requesting…':remaining?`Resend in ${remaining}s`:'Resend confirmation'}
      </button>
      {onChangeEmail&&<button type="button" className="tlink text-sm" onClick={onChangeEmail}>Use a different email</button>}
    </div>
  </section>;
}
