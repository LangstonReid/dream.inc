import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {Link} from 'react-router-dom';
import {ArrowLeft,Check,ChevronDown,Copy} from 'lucide-react';
import {Avatar} from '@/components/dream';
import type {LiveThread} from '@/lib/live/communications';
import type {ThreadMessage} from '@/lib/live/thread';
import {cn} from '@/lib/utils';

export interface LiveThreadViewProps{
  thread:LiveThread;messages:ThreadMessage[];cursor:string|null;
  historyLoading:boolean;initialLoading:boolean;error:string;retryLoading:()=>void;older:()=>void;
  busy:boolean;sending:boolean;text:string;onText:(value:string)=>void;onSend:()=>void;
  suggested:boolean;alerts:boolean;alertConfirmation:string;onAlerts:(on:boolean)=>void;
  accept:()=>void;safety:ReactNode;
}

function PlainMessage({text}:{text:string}){
  return <>{text.split(/(https?:\/\/[^\s<>]+)/g).map((part,i)=>/^https?:\/\//i.test(part)
    ?<a key={i} className="underline break-all" href={part} target="_blank" rel="noopener noreferrer">{part}</a>:part)}</>;
}

function Quote({label,text}:{label:string;text:string}){
  return <figure className="mt-3 border-l-2 border-[var(--accent)] pl-3">
    <figcaption className="eyebrow">{label}</figcaption>
    <blockquote className="mt-1 font-serif text-[15px] italic leading-snug text-ink">“{text}”</blockquote>
  </figure>;
}

export function LiveThreadView(p:LiveThreadViewProps){
  const {thread,messages}=p;
  const first=thread.name.split(' ')[0]||thread.name;
  const hasMessages=messages.length>0;
  const hasSent=messages.some(m=>!m.pending);
  const [open,setOpen]=useState(!hasMessages);
  const [copyStatus,setCopyStatus]=useState<'idle'|'copied'|'failed'>('idle');
  const pane=useRef<HTMLDivElement>(null);
  const nearBottom=useRef(true);
  const anchor=useRef<{height:number;top:number}|null>(null);
  const lastId=messages.at(-1)?.id;
  const lastFrom=messages.at(-1)?.from;
  const firstId=messages[0]?.id;

  // Collapse the card once the conversation starts.
  useEffect(()=>{if(hasSent)setOpen(false);},[hasSent]);

  // Keep position stable when older messages are prepended.
  useLayoutEffect(()=>{
    const el=pane.current,a=anchor.current;
    if(el&&a){el.scrollTop=a.top+(el.scrollHeight-a.height);anchor.current=null;}
  },[firstId]);
  useEffect(()=>{if(!p.historyLoading)anchor.current=null;},[p.historyLoading]);

  // Follow new messages inside the pane only (never scrolls the page).
  useLayoutEffect(()=>{
    const el=pane.current;if(!el||anchor.current)return;
    if(nearBottom.current||lastFrom==='me')el.scrollTop=el.scrollHeight;
  },[lastId,lastFrom,open]);

  const loadOlder=()=>{const el=pane.current;if(el)anchor.current={height:el.scrollHeight,top:el.scrollTop};p.older();};
  const copy=async()=>{
    if(!thread.email)return;
    try{await navigator.clipboard.writeText(thread.email);setCopyStatus('copied');}
    catch{setCopyStatus('failed');}
  };
  useEffect(()=>{
    if(copyStatus==='idle')return;
    const timer=window.setTimeout(()=>setCopyStatus('idle'),2000);
    return()=>window.clearTimeout(timer);
  },[copyStatus]);

  const locked=!thread.unlocked;
  const labels=thread.direction==='help-other'
    ?{dream:'Their Dream',give:'Your Give'}
    :{dream:'Your Dream',give:'Their Give'};
  const canSend=!locked&&!p.busy&&!p.sending&&!!p.text.trim();

  return <div className="mx-auto flex h-[calc(100dvh-56px)] w-full max-w-[680px] flex-col lg:h-[100dvh]" data-testid="live-thread-view">
    <header className="shrink-0 border-b border-line px-4 pb-3 pt-3 sm:px-6">
      <Link to="/matches" className="tlink inline-flex min-h-[44px] items-center gap-1.5 text-[14px]" data-testid="link-back-matches"><ArrowLeft size={15} aria-hidden/>Matches</Link>
      <div className="flex items-center gap-3">
        <Avatar name={thread.name} size={40}/>
        <div className="min-w-0 flex-1">
          <h1 className="person-name truncate" data-testid="text-thread-name">{thread.name}</h1>
          <p className="caption truncate">{thread.eventName}</p>
        </div>
        {thread.unlocked&&thread.email&&<button type="button" onClick={()=>void copy()} className="chip min-h-[40px] max-w-[53%] px-3 py-1 text-[13px]" aria-label={`Copy email address ${thread.email}`} title={thread.email} data-testid="button-copy-email">
          {copyStatus==='copied'?<Check size={14} aria-hidden/>:<Copy size={14} aria-hidden/>}
          <span className="select-text truncate">{copyStatus==='copied'?'Copied':thread.email}</span>
        </button>}
      </div>
      <p className={cn('caption mt-1',copyStatus!=='failed'&&'sr-only')} role="status">
        {copyStatus==='copied'?'Email address copied.':copyStatus==='failed'?'Could not copy the email address.':''}
      </p>
    </header>

    <section className="shrink-0 px-4 pt-3 sm:px-6" aria-labelledby="why-heading">
      <div className="card-flat px-4 py-3">
        {hasSent?<button type="button" className="flex min-h-[36px] w-full items-center justify-between gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] rounded-lg"
          aria-expanded={open} aria-controls="why-body" onClick={()=>setOpen(o=>!o)} data-testid="button-toggle-why">
          <span id="why-heading" className="eyebrow">Why you were introduced</span>
          <ChevronDown size={16} aria-hidden className={cn('text-ink-muted transition-transform duration-200',open&&'rotate-180')}/>
        </button>:<h2 id="why-heading" className="eyebrow">Why you were introduced</h2>}
        {!open&&<p className="caption truncate">{thread.reason}</p>}
        {open&&<div id="why-body" className="max-h-[34dvh] overflow-y-auto pb-1">
          <p className="mt-1 text-[15px] text-ink">{thread.reason}</p>
          {thread.dream&&<Quote label={labels.dream} text={thread.dream}/>}
          {thread.give&&<Quote label={labels.give} text={thread.give}/>}
        </div>}
      </div>
    </section>

    <div ref={pane} className="min-h-[120px] flex-1 overflow-y-auto overscroll-contain px-4 py-3 sm:px-6"
      onScroll={e=>{const el=e.currentTarget;nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;}}
      role="log" aria-label={`Conversation with ${thread.name}`} aria-live="polite" data-testid="pane-messages">
      {p.cursor&&<div className="flex justify-center"><button type="button" className="tlink my-2 min-h-[36px] text-[14px]" disabled={p.historyLoading} onClick={loadOlder} data-testid="button-load-older">{p.historyLoading?'Loading earlier messages':'Load earlier messages'}</button></div>}
      {p.error&&<div className="my-2 rounded-xl bg-paper-2 px-4 py-3 text-[14px]" role="alert">{p.error} <button type="button" className="tlink ml-1" onClick={p.retryLoading} data-testid="button-retry-loading">Try again</button></div>}
      {p.initialLoading&&!hasMessages&&<div className="space-y-3 py-2" role="status">
        <p className="sr-only">Loading messages…</p>
        <div className="h-10 w-2/3 animate-pulse rounded-2xl bg-paper-3"/><div className="ml-auto h-10 w-1/2 animate-pulse rounded-2xl bg-paper-3"/>
      </div>}
      {locked&&<div className="my-2 rounded-xl bg-paper-2 p-4" role="status">
        <p className="text-[15px]">{thread.blocked?'This conversation is closed.':thread.declined?'An introduction was declined. Messaging is locked.':thread.accepted?`Waiting for ${first} to accept.`:'Review this introduction. Messages open once you both accept.'}</p>
        {!thread.blocked&&!thread.declined&&!thread.accepted&&<button type="button" className="btn btn-ink mt-3" disabled={p.busy} onClick={p.accept} data-testid="button-accept">Accept introduction</button>}
      </div>}
      {!p.initialLoading&&!hasMessages&&!locked&&<p className="caption py-2">{thread.host??'Your host'} introduced you. Nothing here yet.</p>}
      {messages.map(m=><div key={m.id} className={cn('my-2.5 flex flex-col',m.from==='me'?'items-end':'items-start')} data-testid={`message-${m.id}`}>
        <p className={cn('max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-[15px] text-ink',m.from==='me'?'rounded-br-md bg-accent-soft':'rounded-bl-md bg-paper-2')}><PlainMessage text={m.text}/></p>
        <span className="caption mt-1 text-[12px]">{m.pending?'Sending':<time dateTime={m.at} title={new Date(m.at).toLocaleString()}>{new Date(m.at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}</time>}</span>
      </div>)}
      <div className="pt-4">{p.safety}</div>
    </div>

    <form className="shrink-0 border-t border-line bg-paper px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 sm:px-6" onSubmit={e=>{e.preventDefault();if(canSend)p.onSend();}}>
      {!locked&&<div className="mb-2">
        <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-3">
          <span className="text-[14px] text-ink">Email me when {first} replies</span>
          <span className="relative inline-flex shrink-0">
            <input type="checkbox" role="switch" className="peer sr-only" checked={p.alerts} disabled={p.busy} aria-describedby="alerts-help" onChange={e=>p.onAlerts(e.target.checked)} data-testid="switch-email-alerts"/>
            <span aria-hidden className="h-6 w-10 rounded-full bg-paper-3 ring-1 ring-[var(--line-strong)] transition-colors duration-150 peer-checked:bg-[var(--ink)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)]"/>
            <span aria-hidden className="pointer-events-none absolute left-1 top-1 h-4 w-4 rounded-full bg-[var(--card-surface)] shadow transition-transform duration-150 peer-checked:translate-x-4"/>
          </span>
        </label>
        <p id="alerts-help" className="caption text-[12px]">One email at most every 10 minutes. You can turn this off anytime.</p>
        <p className="caption text-[12px]" role="status" data-testid="text-alert-confirmation">{p.alertConfirmation}</p>
      </div>}
      {p.suggested&&!hasMessages&&!locked&&<p id="suggest-help" className="caption mb-1.5 text-[12px]">A first message to get you started. Edit it or write your own.</p>}
      <label className="sr-only" htmlFor="live-thread-composer">Message {thread.name}</label>
      <textarea id="live-thread-composer" className="field block max-h-[30dvh]" rows={3} maxLength={2000} disabled={locked||p.busy}
        value={p.text} onChange={e=>p.onText(e.target.value)} aria-describedby={p.suggested&&!hasMessages?'suggest-help composer-help':'composer-help'}
        onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.keyCode!==229){e.preventDefault();if(canSend)p.onSend();}}}
        placeholder={locked?'Messaging is locked':`Write to ${first}`} data-testid="input-composer"/>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p id="composer-help" className="caption text-[12px]">Enter to send. Shift+Enter for a new line.</p>
        <button type="submit" className="btn btn-ink shrink-0" disabled={!canSend} data-testid="button-send">{p.sending?'Sending':'Send'}</button>
      </div>
    </form>
  </div>;
}

export default LiveThreadView;
