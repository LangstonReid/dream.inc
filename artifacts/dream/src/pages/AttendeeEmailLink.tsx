import {useEffect,useRef,useState} from 'react';
import {Link,useLocation,useNavigate} from 'react-router-dom';
import type {AttendeeEmailLinkResult} from '@workspace/api-client-react';
import {Wordmark} from '@/components/dream';
import {emailLinkSession,requestEmailLink} from '@/lib/live/attendee-email-link';
import {requireSupabase} from '@/lib/live/client';

const validToken=/^#[A-Za-z0-9_-]{43}$/;
const validDestination=/^\/(?:profile|(?:matches|messages)\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;

export default function AttendeeEmailLink(){
  const {hash}=useLocation();
  const nav=useNavigate();
  const [state,setState]=useState<AttendeeEmailLinkResult|null>(null);
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState('');
  const [attempt,setAttempt]=useState(0);
  const acting=useRef(false),inspected=useRef<string|null>(null);
  const token=validToken.test(hash)?hash.slice(1):'';
  useEffect(()=>{
    const title=document.title;
    document.title='Continue to Dream';
    const tag=document.createElement('meta');
    tag.name='referrer';tag.content='no-referrer';document.head.appendChild(tag);
    return ()=>{document.title=title;tag.remove();};
  },[]);
  useEffect(()=>{
    let alive=true;
    setState(null);setNote('');
    if(!token){setState({status:'unavailable'});return;}
    void (async()=>{
      try{
        const session=await emailLinkSession();
        const result=await requestEmailLink({action:'inspect',token},session?.access_token);
        if(!alive)return;
        inspected.current=session?.user.id??null;
        if(result.status==='direct'&&result.destination&&validDestination.test(result.destination))
          nav(result.destination,{replace:true});
        else setState(result);
      }catch{if(alive)setState({status:'retry'});}
    })();
    return ()=>{alive=false;};
  },[token,attempt,nav]);

  async function open(){
    if(acting.current||!token||state?.status!=='preview')return;
    acting.current=true;setBusy(true);setNote('');
    try{
      const previous=await emailLinkSession();
      if((previous?.user.id??null)!==inspected.current){setAttempt(n=>n+1);return;}
      const result=await requestEmailLink({action:'continue',token,switchAccount:!!state.switchAccount},previous?.access_token);
      const destination=result.destination;
      if(destination&&validDestination.test(destination)){
        if(result.status==='direct'){nav(destination,{replace:true});return;}
        if(result.status==='session'&&result.session&&result.userId){
          // Do not overwrite another tab's newer sign-in if it changed while
          // the server was verifying the link.
          const active=await emailLinkSession();
          if((active?.user.id??null)!==(previous?.user.id??null)){
            setAttempt(n=>n+1);return;
          }
          const accepted=await requireSupabase().auth.setSession(result.session);
          if(accepted.error||accepted.data.user?.id!==result.userId)throw new Error('Could not start your session.');
          nav(destination,{replace:true});return;
        }
      }
      if(result.status==='busy')setNote('This link is already being opened. Wait a moment and try again.');
      else if(result.status==='retry')setNote('Could not sign you in. Please try again.');
      else if(result.status==='preview')setAttempt(n=>n+1);
      else setState(result);
    }catch{setNote('Could not sign you in. Please try again.');}
    finally{acting.current=false;setBusy(false);}
  }

  const preview=state?.status==='preview';
  const name=state?.firstName||'Guest';
  return <main className="flex min-h-screen items-center justify-center bg-paper px-5 py-12 sm:px-6">
    <div className="card w-full max-w-[440px] p-6 sm:p-8">
      <Wordmark to="/" />
      <p className="eyebrow mt-7 text-accent">Your link from Dream</p>
      <h1 className="h3 mt-2">Continue to Dream</h1>
      {!state&&<p className="mt-4 text-sm text-ink-muted" role="status">Checking your link…</p>}
      {preview&&<>
        <p className="mt-4 text-[15px] leading-relaxed text-ink-muted">
          {state.switchAccount?`You’re signed in to a different account. This link is for ${name}.`:`This link is for ${name}. You don’t need a password.`}
        </p>
        {note&&<p className="mt-4 text-sm text-ink" role="alert">{note}</p>}
        <button type="button" className="btn btn-ink mt-6 min-h-12 w-full" disabled={busy} onClick={()=>void open()}>
          {busy?'Opening Dream…':state.switchAccount?`Switch to ${name}`:`Continue as ${name}`}
        </button>
        <p className="mt-3 text-xs leading-relaxed text-ink-muted">Only use this link if the email was meant for you.</p>
      </>}
      {state?.status==='resent'&&<p className="mt-4 text-[15px]" role="status">This link has been used. We just sent a fresh one to {state.maskedEmail}.</p>}
      {state?.status==='wait'&&<p className="mt-4 text-[15px]" role="status">A new link is on its way. Give it a minute.</p>}
      {state?.status==='limited'&&<p className="mt-4 text-[15px]" role="status">We can’t send another link yet. Use your latest email or sign in to Dream.</p>}
      {state?.status==='retry'&&<>
        <p className="mt-4 text-sm" role="alert">Could not check your link. Try again.</p>
        <button type="button" className="btn btn-ink mt-6 w-full" onClick={()=>setAttempt(n=>n+1)}>Try again</button>
      </>}
      {state?.status==='unavailable'&&<p className="mt-4 text-sm">This link can’t be opened. You can still sign in to Dream.</p>}
      {state&&!preview&&state.status!=='direct'&&state.status!=='session'&&<Link to="/signin" className="tlink mt-5 inline-block text-sm">Go to sign in</Link>}
    </div>
  </main>;
}
