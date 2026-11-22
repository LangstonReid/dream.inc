import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '@/lib/store';
import { incomingAuthReturn, requireSupabase } from '@/lib/live/client';
import { completeAuthReturn, type AuthReturn } from '@/lib/live/auth-return';
import { requestAuthFlowEmail } from '@/lib/live/auth-email';
import { accountDestination, allowPasswordRecovery, AuthFlowError, authCallbackUrl, authEmailAddress, authEmailButton,
  authLinkExpired, authMessage, authRateLimited, claimAuthReplacement, clearAuthIntent, pendingAuthNext, recentAuthEmail, rememberAuthIntent } from '@/lib/live/auth-flow';
import { useAuthEmailCooldown } from '@/lib/live/use-auth-email-cooldown';

const missing:AuthReturn={kind:'missing',next:null,email:'',currentEmail:'',flow:'signin',recovery:false,create:false};
const heading={recovery:'Reset your password',signup:'Confirm your email',signin:'Sign in to Dream',email_change:'Confirm your email change',invite:'Accept your invitation'};

export default function AuthCallback() {
  const {refresh}=useStore();
  const nav=useNavigate();
  const cooldown=useAuthEmailCooldown();
  const input=incomingAuthReturn??missing;
  const [email,setEmail]=useState(()=>input.email||recentAuthEmail());
  const [code,setCode]=useState('');
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [expired,setExpired]=useState(input.kind==='missing'||input.kind==='error');
  const [resent,setResent]=useState(false);
  const [partial,setPartial]=useState(false);
  const [verified,setVerified]=useState<NonNullable<Awaited<ReturnType<typeof completeAuthReturn>>>|null>(null);
  const working=useRef(false);
  const attempted=useRef(false);
  const title=input.create?'Create your password':heading[input.flow];
  const button=input.create?'Create my password':authEmailButton[input.flow];

  async function requestReplacement() {
    const address=authEmailAddress(email);
    if(!address){setError('That link has already been used or has expired. Enter your email to get a new one.');return;}
    if(attempted.current)return;
    attempted.current=true;
    setError('');
    const original=input.kind==='otp'?input.tokenHash:input.kind==='code'?input.code:input.kind==='tokens'?input.refreshToken:'';
    const waiting='A new link is on its way. Give it a minute.';
    if(cooldown.blocked()||!await claimAuthReplacement(original)){
      setNotice(waiting);setResent(true);return;
    }
    try{
      const client=requireSupabase();
      const flow=input.flow==='invite'?'signin':input.flow;
      // The resend endpoint accepts the current email, and only reissues an
      // already-pending email change. Never start a change from an emailed URL.
      const currentEmail=flow==='email_change'?(input.currentEmail||address):address;
      rememberAuthIntent(address,input.next);
      await requestAuthFlowEmail(client.auth,{flow,email:address,currentEmail,
        redirectTo:authCallbackUrl(window.location.origin,import.meta.env.BASE_URL,input.next,flow,input.create)});
      cooldown.requested();
      setNotice(`That link has already been used or has expired. We just sent a new one to ${address}.`);
      setResent(true);
    }catch(cause){
      if(authRateLimited(cause)){cooldown.requested();setNotice(waiting);setResent(true);}
      else setError('We could not send a new link. Check your connection or use the code from your latest email.');
    }
  }

  async function run(action:'link'|'code'|'resend'|'continue',event?:FormEvent) {
    event?.preventDefault();
    if(working.current)return;
    working.current=true;setBusy(true);setError('');
    try{
      if(action==='resend'){await requestReplacement();return;}
      if(action==='code'&&(!authEmailAddress(email)||!/^\d{6,10}$/.test(code)))return;
      const result=verified??await completeAuthReturn(requireSupabase(),input,action==='code'?{email,code}:undefined);
      if(!result){setPartial(true);return;}
      setVerified(result);
      if(result.recovery){
        allowPasswordRecovery(result.user.id);
        nav(`/signin?reset=1${input.create?'&intent=create':''}`,{replace:true});
      }else{
        const state=await refresh();
        if(!state||state.capture?.userId!==result.user.id)throw new AuthFlowError('account_loading');
        const target=accountDestination(state,result.user.id,result.next??pendingAuthNext(result.user.email??''));
        clearAuthIntent(result.user.email??'');
        nav(target,{replace:true});
      }
    }catch(cause){
      if(action==='link'&&authLinkExpired(cause)){setExpired(true);await requestReplacement();}
      else if(action==='code'&&authLinkExpired(cause))setError('That code did not work. Check the address and use the code from your latest email.');
      else if(authRateLimited(cause))setError('Too many attempts. Wait a minute, then try again.');
      else setError(authMessage(cause));
    }finally{working.current=false;setBusy(false);}
  }

  return <main className="flex min-h-screen items-center justify-center bg-paper px-6 py-16">
    <div className="card w-full max-w-lg p-8">
      <p className="eyebrow">Your account</p>
      <h1 className="h3 mt-3">{title}</h1>
      {partial?<><p className="mt-4" role="status">This address is confirmed. Check your other email address to finish the change.</p>
        <Link className="tlink mt-4 inline-block" to="/settings">Back to settings</Link></>
      :<><p className="mt-4 text-sm text-ink-muted">{verified?'Your email is verified.':expired
        ?'Use a code from your email or get a new link.':'Press the button to continue securely.'}</p>
        {error&&<p className="mt-4 text-sm text-red-800" role="alert">{error}</p>}
        {notice&&<p className="mt-4 rounded-xl bg-paper-2 p-3 text-sm" role="status">{notice}</p>}
        {verified?<button type="button" className="btn btn-ink mt-6 w-full" disabled={busy} onClick={()=>void run('continue')}>{busy?'Opening…':'Continue'}</button>
        :<>{!expired&&<button type="button" className="btn btn-ink mt-6 w-full" disabled={busy} onClick={()=>void run('link')}>{busy?'Checking…':button}</button>}
          {expired&&!resent&&!attempted.current&&<form className="mt-6 flex flex-col gap-3" onSubmit={event=>void run('resend',event)}>
            {!input.email&&<label className="label">Email<input type="email" className="field mt-1" autoComplete="email" required value={email} onChange={event=>setEmail(event.target.value)}/></label>}
            <button className="btn btn-ink" disabled={busy}>{busy?'Please wait…':'Email me a new link'}</button>
          </form>}
          <details className="mt-6">
            <summary className="tlink cursor-pointer text-sm">Enter the code from your email</summary>
            <form className="mt-4 flex flex-col gap-3" onSubmit={event=>void run('code',event)}>
              <label className="label">Email<input type="email" className="field mt-1" autoComplete="email" required value={email} onChange={event=>setEmail(event.target.value)}/></label>
              <label className="label">Code from your email<input className="field mt-1 font-mono tracking-widest" inputMode="numeric" autoComplete="one-time-code"
                pattern="[0-9]{6,10}" required value={code} onChange={event=>setCode(event.target.value.replace(/\D/g,'').slice(0,10))}/></label>
              <button className="btn btn-outline" disabled={busy||code.length<6}>{busy?'Checking…':'Verify and continue'}</button>
            </form>
          </details>
          {expired&&input.flow==='signup'&&<Link className="tlink mt-5 inline-block text-sm"
            to={`/signin${input.next?`?next=${encodeURIComponent(input.next)}`:''}`}>Already confirmed your email? Sign in</Link>}
        </>}
      </>}
    </div>
  </main>;
}
