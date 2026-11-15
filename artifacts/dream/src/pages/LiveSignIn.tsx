import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Page, Wordmark } from '@/components/dream';
import { ConfirmationPanel } from '@/components/confirmation-panel';
import { requireSupabase } from '@/lib/live/client';
import { useStore } from '@/lib/store';
import { accountDestination, authCallbackUrl, AuthFlowError, authMessage, clearAuthIntent, clearPasswordRecovery, hasPasswordRecovery, normalizedEmail, pendingAuthIntent, pendingAuthNext, rememberAuthIntent, safeAuthNext } from '@/lib/live/auth-flow';
import { useAuthEmailCooldown } from '@/lib/live/use-auth-email-cooldown';
import { requestAccountEmail, signupWithEmail } from '@/lib/live/auth-email';
import type { EmailVerificationType } from '@/lib/live/auth-email';

type Mode='signin'|'signup'|'recover'|'reset'|'confirm';
export default function LiveSignIn() {
  const [params]=useSearchParams();
  const initial=params.get('reset')==='1'?'reset':params.get('mode');
  const [mode,setMode]=useState<Mode>(['signup','recover','reset','confirm'].includes(initial??'')?initial as Mode:'signin');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [confirmPassword,setConfirmPassword]=useState('');
  const [firstName,setFirstName]=useState('');
  const [lastName,setLastName]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [confirmation,setConfirmation]=useState('');
  const [confirmationType,setConfirmationType]=useState<EmailVerificationType>('signup');
  const [needsConfirmation,setNeedsConfirmation]=useState(false);
  const {state,refresh}=useStore();
  const nav=useNavigate();
  const cooldown=useAuthEmailCooldown();
  const next=safeAuthNext(params.get('next'));
  const userId=state.capture?.userId;
  const account=userId?state.attendee.accounts[userId]:null;
  const validRecovery=hasPasswordRecovery(userId);
  const attendee=next?.startsWith('/onboard');
  useEffect(()=>{
    setMode(['signup','recover','reset','confirm'].includes(initial??'')?initial as Mode:'signin');
    setConfirmation('');setConfirmationType('signup');setError('');setMessage('');setPassword('');setConfirmPassword('');setNeedsConfirmation(false);
  },[initial]);
  const resumeDestination=account?accountDestination(state,account.id,next??pendingAuthNext(account.email)):null;
  useEffect(()=>{
    if(!account||mode==='recover'||mode==='reset'||!pendingAuthIntent(account.email))return;
    let active=true;
    void requireSupabase().auth.getUser().then(result=>{
      if(!active||result.error||result.data.user?.id!==account.id||!result.data.user.email_confirmed_at)return;
      clearAuthIntent(account.email);
      nav(resumeDestination!,{replace:true});
    }).catch(()=>{ /* Leave sign-in available if the session cannot be verified. */ });
    return ()=>{active=false;};
  },[account?.id,account?.email,mode,resumeDestination,nav]);
  function changeMode(value:Mode) {
    setMode(value);setError('');setMessage('');setPassword('');setConfirmPassword('');setConfirmation('');setNeedsConfirmation(false);
    nav(`/signin?mode=${value}${next?`&next=${encodeURIComponent(next)}`:''}`,{replace:true});
  }
  async function finish(user:{id:string;email?:string;email_confirmed_at?:string}) {
    if(!user.email_confirmed_at)throw new AuthFlowError('confirmation_missing');
    const fresh=await refresh();
    if(!fresh||fresh.capture?.userId!==user.id)throw new AuthFlowError('account_loading');
    const target=accountDestination(fresh,user.id,next??pendingAuthNext(user.email??''));
    clearAuthIntent(user.email??'');
    nav(target,{replace:true});
  }
  async function submit(event:FormEvent) {
    event.preventDefault();
    if(busy)return;
    setError('');setMessage('');setBusy(true);
    try{
      const client=requireSupabase(),address=normalizedEmail(email);
      if(mode==='recover'){
        if(cooldown.blocked())return;
        rememberAuthIntent(address,next);
        const result=await client.auth.resetPasswordForEmail(address,{redirectTo:authCallbackUrl(window.location.origin,import.meta.env.BASE_URL,next,true)});
        if(result.error)throw result.error;
        cooldown.requested();
        setMessage('If this address has an account, look for a password reset email. Check your spam folder too.');
      }else if(mode==='reset'){
        if(!validRecovery)throw new AuthFlowError('invalid_link');
        if(password!==confirmPassword){setError('Your new passwords do not match.');return;}
        const result=await client.auth.updateUser({password});
        if(result.error)throw result.error;
        clearPasswordRecovery();setPassword('');setConfirmPassword('');
        try{await finish(result.data.user);}
        catch{
          // The password is already saved. A profile-loading failure must not
          // invite the user to submit the same password change again.
          nav(`/signin?password=updated${next?`&next=${encodeURIComponent(next)}`:''}`,{replace:true});
        }
      }else if(mode==='confirm'){
        if(cooldown.blocked())return;
        rememberAuthIntent(address,next);
        await requestAccountEmail(client.auth,{email:address,redirectTo:authCallbackUrl(window.location.origin,import.meta.env.BASE_URL,next)});
        cooldown.requested();setConfirmationType('email');setConfirmation(address);
      }else if(mode==='signup'){
        if(!firstName.trim()||!lastName.trim()){setError('Add your first and last name.');return;}
        if(cooldown.blocked())return;
        rememberAuthIntent(address,next);
        const outcome=await signupWithEmail(client.auth,{
          email:address,password,firstName,lastName,
          redirectTo:authCallbackUrl(window.location.origin,import.meta.env.BASE_URL,next),
        });
        setPassword('');
        if(outcome.session)await finish(outcome.session.user);
        else{cooldown.requested();setConfirmationType(outcome.verificationType);setConfirmation(address);}
      }else{
        const result=await client.auth.signInWithPassword({email:address,password});
        if(result.error)throw result.error;
        setPassword('');
        await finish(result.data.user);
      }
    }catch(error){
      setError(authMessage(error));
      setNeedsConfirmation(!!error&&typeof error==='object'&&'code' in error&&error.code==='email_not_confirmed');
    }
    finally{setBusy(false);}
  }
  const emailAction=mode==='signup'||mode==='recover'||mode==='confirm';
  const heading=mode==='signup'?'Create your account':mode==='recover'?'Reset your password':mode==='reset'?'Choose a new password':mode==='confirm'?'Confirm your email':'Welcome back.';
  return <div className="dot-grid min-h-screen bg-paper"><header className="wrap flex h-[68px] items-center"><Wordmark /></header>
    <main className="flex justify-center px-6 pb-20 pt-12"><Page className="w-full max-w-[460px]"><div className="card card-lg p-7 sm:p-10">
      <p className="eyebrow">{attendee?'Return to your community':mode==='signup'?'Host your community':'Your account'}</p>
      <h1 className="h3 mt-3 text-[32px]">{confirmation?'Check your email':heading}</h1>
      {mode==='signin'&&params.get('password')==='updated'&&<p className="mt-3 text-sm" role="status">Your password was updated. Sign in to continue.</p>}
      {mode==='signup'&&!confirmation&&<p className="mt-3 text-sm text-ink-muted">Create your account, confirm your email, and you’re in.</p>}
      {confirmation?<div className="mt-5"><ConfirmationPanel embedded email={confirmation} next={next} verificationType={confirmationType} onVerificationTypeChange={setConfirmationType} onChangeEmail={()=>{setConfirmation('');setEmail('');setError('');}} /></div>
        :mode==='reset'&&!validRecovery?<div className="mt-6"><p role="alert">Open a fresh password reset email in this browser to choose a new password.</p><button className="btn btn-ink mt-5 w-full" onClick={()=>changeMode('recover')}>Request a reset link</button></div>
          :<form onSubmit={submit} className="mt-7 flex flex-col gap-4">
            {mode==='signup'&&<div className="grid grid-cols-2 gap-3">{(['First name','Last name'] as const).map((label,i)=><label key={label} className="label">{label}<input required maxLength={100} className="field mt-1" autoComplete={i?'family-name':'given-name'} value={i?lastName:firstName} onChange={event=>(i?setLastName:setFirstName)(event.target.value)} /></label>)}</div>}
            {mode!=='reset'&&<label className="label" htmlFor="live-email">Email<input id="live-email" type="email" autoComplete="email" required className="field mt-1" value={email} onChange={event=>setEmail(event.target.value)} data-testid="input-email" /></label>}
            {(mode==='signin'||mode==='signup'||mode==='reset')&&<label className="label" htmlFor="live-password">{mode==='reset'?'New password':'Password'}<input id="live-password" type="password" autoComplete={mode==='signin'?'current-password':'new-password'} required minLength={8} className="field mt-1" value={password} onChange={event=>setPassword(event.target.value)} data-testid="input-password" />{mode==='signup'&&<span className="caption mt-1 block">At least 8 characters.</span>}</label>}
            {mode==='reset'&&<label className="label" htmlFor="live-password-confirm">Confirm new password<input id="live-password-confirm" type="password" autoComplete="new-password" required minLength={8} className="field mt-1" value={confirmPassword} onChange={event=>setConfirmPassword(event.target.value)} /></label>}
            {error&&<p className="text-[14px] text-red-800" role="alert">{error}</p>}
            {message&&<p className="rounded-xl bg-paper-2 p-3 text-[14px]" role="status">{message}</p>}
            <button className="btn btn-ink w-full" disabled={busy||(emailAction&&cooldown.remaining>0)} data-testid="button-auth-submit">
              {busy?'Please wait…':emailAction&&cooldown.remaining?`Try again in ${cooldown.remaining}s`:mode==='signup'?'Create account':mode==='recover'?'Send reset link':mode==='reset'?'Update password':mode==='confirm'?'Request confirmation':'Sign in'}
            </button>
          </form>}
      {!confirmation&&<div className="mt-5 flex flex-col items-start gap-3 text-[14px]">
        {account&&mode!=='reset'&&<><p className="break-all text-ink-muted">Currently signed in as {account.email}.</p><button className="tlink" onClick={()=>void (async()=>{
          try{const result=await requireSupabase().auth.getUser();if(result.error)throw result.error;if(!result.data.user)throw new AuthFlowError('account_loading');await finish(result.data.user);}
          catch(error){setError(authMessage(error));}
        })()}>Continue to your account</button></>}
        {(mode==='signup'||mode==='signin')?<><button className="tlink" onClick={()=>changeMode(mode==='signup'?'signin':'signup')}>{mode==='signup'?'Already have an account? Sign in':'New here? Create an account'}</button>
          {mode==='signin'&&<button className="tlink" onClick={()=>changeMode('recover')}>Forgot your password?</button>}
          {needsConfirmation&&<button className="tlink" onClick={()=>changeMode('confirm')}>Resend confirmation email</button>}
        </>:<button className="tlink" onClick={()=>changeMode('signin')}>Back to sign in</button>}
      </div>}
      {!confirmation&&<p className="caption mt-7">Joining as an attendee? <Link to="/join" className="tlink">Open your invitation</Link>.</p>}
      <Link to="/" className="tlink mt-4 inline-block text-[13px]">Back to Dream</Link>
    </div></Page></main></div>;
}
