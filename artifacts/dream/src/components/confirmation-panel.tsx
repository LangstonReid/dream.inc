import { useState } from 'react';
import { Link } from 'react-router-dom';
import { requireSupabase } from '@/lib/live/client';
import { authCallbackUrl, authMessage, authRateLimited, normalizedEmail, rememberAuthIntent } from '@/lib/live/auth-flow';
import { useAuthEmailCooldown } from '@/lib/live/use-auth-email-cooldown';
import { requestAuthFlowEmail, verifyAccountEmailCode } from '@/lib/live/auth-email';
import type { EmailVerificationType } from '@/lib/live/auth-email';

export function ConfirmationPanel({email,next,onChangeEmail,embedded=false,verificationType='signup'}: {email:string;next:string|null;onChangeEmail?:()=>void;embedded?:boolean;verificationType?:EmailVerificationType}) {
  const displayEmail=normalizedEmail(email);
  const cooldown=useAuthEmailCooldown();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [requested,setRequested] = useState(false);
  const [code,setCode]=useState('');
  const [verified,setVerified]=useState(false);
  const remaining=cooldown.remaining;
  async function resend() {
    if (busy || remaining || cooldown.blocked()) return;
    setBusy(true);setError('');
    try {
      rememberAuthIntent(email,next);
      const flow=verificationType==='signup'?'signup':'signin';
      await requestAuthFlowEmail(requireSupabase().auth,{
        email,flow,redirectTo:authCallbackUrl(window.location.origin,import.meta.env.BASE_URL,next,flow),
      });
      cooldown.requested();setRequested(true);
    } catch(error){
      if(authRateLimited(error)){cooldown.requested();setError('A new link is on its way. Give it a minute.');}
      else setError(authMessage(error));
    }
    finally{setBusy(false);}
  }
  async function confirmCode(){
    if(busy)return;
    setBusy(true);setError('');
    try{
      rememberAuthIntent(email,next);
      await verifyAccountEmailCode(requireSupabase().auth,email,code,verificationType);
      setCode('');setVerified(true);
    }catch(error){setError(authMessage(error));}
    finally{setBusy(false);}
  }
  const signin=`/signin${next?`?next=${encodeURIComponent(next)}`:''}`;
  return <section className={embedded?'':'card-flat p-5'} aria-label="Email confirmation">
    {!embedded&&<h2 className="h3 text-2xl">Check your email</h2>}
    <p className="mt-3 text-[15px]">Check <strong className="break-all">{displayEmail}</strong> for an email from Dream. It confirms a new account or securely signs you in to your existing one.</p>
    <p className="mt-3 text-[14px] text-ink-muted">Enter the code here to keep your onboarding answers in this browser, or open the email link in this same browser. Check spam if it hasn’t arrived.</p>
    {requested&&<p className="mt-3 text-sm" role="status">Email requested. Check your inbox and spam folder for the latest link and code.</p>}
    {verified&&<p className="mt-3 text-sm" role="status">Email verified. Loading your account…</p>}
    {error&&<p className="mt-3 text-sm text-red-800" role="alert">{error}</p>}
    <form className="mt-5 flex flex-col gap-3" onSubmit={event=>{event.preventDefault();void confirmCode();}}>
      <label className="label" htmlFor="confirmation-email-code">Code from your email</label>
      <input id="confirmation-email-code" className="field font-mono tracking-widest" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={event=>setCode(event.target.value.replace(/\D/g,'').slice(0,10))} minLength={6} maxLength={10} pattern="[0-9]{6,10}" required placeholder="Enter your code" disabled={busy||verified} />
      <button type="submit" className="btn btn-accent" disabled={busy||verified||code.length<6}>{busy?'Checking…':'Verify and continue'}</button>
    </form>
    <div className="mt-5 flex flex-col gap-3">
      <Link to={signin} className="btn btn-accent" data-testid="link-confirmation-signin">Already have an account? Sign in</Link>
      <button type="button" className="btn btn-outline" onClick={()=>void resend()} disabled={busy||remaining>0} data-testid="button-resend-confirmation">
        {busy?'Please wait…':remaining?`Resend in ${remaining}s`:'Email me another link and code'}
      </button>
      {onChangeEmail&&<button type="button" className="tlink text-sm" onClick={onChangeEmail}>Use a different email</button>}
    </div>
  </section>;
}
