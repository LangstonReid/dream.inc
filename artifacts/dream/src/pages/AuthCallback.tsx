import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '@/lib/store';
import { finishIncomingAuth, incomingAuthReturn } from '@/lib/live/client';
import { accountDestination, allowPasswordRecovery, AuthFlowError, authMessage, clearAuthIntent, pendingAuthNext } from '@/lib/live/auth-flow';

export default function AuthCallback() {
  const {refresh}=useStore();
  const nav=useNavigate();
  const [error,setError]=useState('');
  const [attempt,setAttempt]=useState(0);
  const working=useRef(false);
  const next=incomingAuthReturn?.next??null;
  useEffect(()=>{
    let active=true;
    async function finish(){
      if(working.current)return;
      working.current=true;setError('');
      try{
        const result=await finishIncomingAuth();
        const state=await refresh();
        if(!state||state.capture?.userId!==result.user.id)throw new AuthFlowError('account_loading');
        const target=accountDestination(state,result.user.id,result.next??pendingAuthNext(result.user.email??''));
        if(!active)return;
        if(result.recovery){
          allowPasswordRecovery(result.user.id);
          nav(`/signin?reset=1&next=${encodeURIComponent(target)}`,{replace:true});
        }else{
          clearAuthIntent(result.user.email??'');
          nav(target,{replace:true});
        }
      }catch(error){if(active)setError(authMessage(error));}
      finally{working.current=false;}
    }
    void finish();
    return()=>{active=false;};
  },[refresh,nav,attempt]);
  const suffix=next?`&next=${encodeURIComponent(next)}`:'';
  return <main className="flex min-h-screen items-center justify-center bg-paper px-6 py-16">
    <div className="card w-full max-w-lg p-8">
      <h1 className="h3">{error?'Let’s get you back in':'Completing your email link…'}</h1>
      {error?<><p className="mt-4 text-[15px]" role="alert">{error}</p>
        <div className="mt-6 flex flex-col gap-3">
          <button className="btn btn-outline" onClick={()=>setAttempt(value=>value+1)}>Retry</button>
          <Link className="btn btn-ink" to={`/signin?mode=signin${suffix}`}>Sign in</Link>
          <Link className="tlink text-center text-sm" to={`/signin?mode=confirm${suffix}`}>Request a new confirmation</Link>
          <Link className="tlink text-center text-sm" to={`/signin?mode=recover${suffix}`}>Request a password reset</Link>
        </div></>:<p className="mt-4 text-ink-muted" role="status">Please wait while we securely load your account and return you to the right place.</p>}
    </div>
  </main>;
}
