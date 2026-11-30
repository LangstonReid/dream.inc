import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowLeft,ChevronDown,Lock,MoreHorizontal} from 'lucide-react';
import {Avatar} from '@/components/dream';
import {EmailChip} from '@/components/attendee/introduction-details';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
import type {LiveThread} from '@/lib/live/communications';
import type {ThreadMessage} from '@/lib/live/thread';
import {cn} from '@/lib/utils';
import {introductionSummary} from '@/lib/introduction-summary';
import './messages-inbox.css';

export interface LiveThreadViewProps{
  thread:LiveThread;messages:ThreadMessage[];cursor:string|null;
  historyLoading:boolean;initialLoading:boolean;error:string;retryLoading:()=>void;older:()=>void;
  busy:boolean;sending:boolean;text:string;onText:(value:string)=>void;onSend:()=>void;
  suggested:boolean;alerts:boolean;alertConfirmation:string;onAlerts:(on:boolean)=>void;
  accept:()=>void;options:ReactNode;
  onBack?:()=>void;connection?:string;
}

function PlainMessage({text}:{text:string}){
  return <>{text.split(/(https?:\/\/[^\s<>]+)/g).map((part,i)=>/^https?:\/\//i.test(part)
    ?<a key={i} className="underline break-all" href={part} target="_blank" rel="noopener noreferrer">{part}</a>:part)}</>;
}

function Quote({label,text}:{label:string;text:string}){
  return <figure className="mt-source">
    <figcaption className="eyebrow" style={{color:'var(--ink-2)'}}>{label}</figcaption>
    <blockquote className="mt-2 text-[14px] leading-relaxed text-ink">“{text}”</blockquote>
  </figure>;
}

function connectionLabel(c:string){
  const k=c.toLowerCase();
  if(k==='live'||k==='connected'||k==='open'||k==='subscribed')return 'Live';
  if(k==='connecting')return 'Connecting';
  if(k==='reconnecting')return 'Reconnecting';
  if(k==='offline'||k==='closed')return 'Offline';
  if(k==='error'||k==='channel_error'||k==='timed_out')return 'Connection lost';
  return c;
}

export function LiveThreadView(p:LiveThreadViewProps){
  const {thread,messages}=p;
  const first=thread.name.split(' ')[0]||thread.name;
  const hasMessages=messages.length>0;
  const hasSent=messages.some(m=>!m.pending);
  const [open,setOpen]=useState(!hasMessages);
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
  },[lastId,lastFrom]);

  const loadOlder=()=>{const el=pane.current;if(el)anchor.current={height:el.scrollHeight,top:el.scrollTop};p.older();};
  const locked=!thread.unlocked;
  const summary=introductionSummary(thread);
  const knownRoles=thread.unlocked&&!!thread.direction;
  const dreamer=thread.direction==='help-other'?thread.name:'You';
  const giver=thread.direction==='help-other'?'You':thread.name;
  const canSend=!locked&&!p.busy&&!p.sending&&!!p.text.trim();
  const live=p.connection?connectionLabel(p.connection):'';
  const liveState=live==='Live'?'live':live==='Connecting'?'connecting':live==='Reconnecting'?'reconnecting':live==='Offline'?'offline':'error';

  return <div className="mt-root" data-testid="live-thread-view" data-tour="messages-thread" aria-busy={p.initialLoading}>
    <header className="mt-head">
      <div className="mt-col flex items-center gap-2 px-3 py-2.5 sm:px-6">
        {p.onBack&&<button type="button" className="icon-btn h-11 w-11 border-0 lg:hidden" onClick={p.onBack} aria-label="Back to messages" data-testid="button-back-inbox"><ArrowLeft size={18} aria-hidden/></button>}
        <Avatar name={thread.name} size={40}/>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="person-name truncate" style={{fontSize:19}} data-testid="text-thread-name" data-tour="guide-native-thread-name">{thread.name}</h1>
            {thread.eventName&&<span className="mt-tag" style={{maxWidth:'clamp(70px,18vw,160px)'}} title={thread.eventName}>{thread.eventName}</span>}
          </div>
          <p className="mt-match" title={thread.reason||thread.eventName}>{thread.reason?`Matched because ${thread.reason}`:`Matched through ${thread.eventName}`}</p>
        </div>
        {live&&<span className="mt-live hidden sm:inline-flex" data-state={liveState} role="status" data-testid="status-connection"><i aria-hidden/>{live}</span>}
        {thread.unlocked&&thread.email&&<EmailChip email={thread.email} className="hidden max-w-[220px] xl:inline-flex"/>}
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" className="icon-btn h-11 w-11 shrink-0 border border-line" aria-label="Conversation options" title="Conversation options" data-testid="button-thread-options">
              <MoreHorizontal size={18} aria-hidden/>
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" sideOffset={7} className="messages-inbox-options card max-h-[75dvh] w-[min(320px,calc(100vw-32px))] overflow-y-auto p-4" aria-label="Conversation options">
            {live&&<p className="mt-live mb-3 sm:hidden" data-state={liveState}><i aria-hidden/>{live}</p>}
            {thread.unlocked&&thread.email&&<div className="mb-3 xl:hidden"><EmailChip email={thread.email} className="max-w-full"/></div>}
            {!locked&&<div className="mb-3 border-b border-line pb-3">
              <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3">
                <span className="text-[14px] text-ink">Email me when {first} replies</span>
                <span className="relative inline-flex shrink-0">
                  <input type="checkbox" role="switch" className="peer sr-only" checked={p.alerts} disabled={p.busy} aria-describedby="alerts-help" onChange={e=>p.onAlerts(e.target.checked)} data-testid="switch-email-alerts"/>
                  <span aria-hidden className="h-6 w-10 rounded-full bg-paper-3 ring-1 ring-[var(--line-strong)] transition-colors duration-150 peer-checked:bg-[var(--dream-purple)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--dream-purple)]"/>
                  <span aria-hidden className="pointer-events-none absolute left-1 top-1 h-4 w-4 rounded-full bg-[var(--card-surface)] shadow transition-transform duration-150 peer-checked:translate-x-4"/>
                </span>
              </label>
              <p id="alerts-help" className="text-[12px] text-ink-2">One email at most every 10 minutes. You can turn this off anytime.</p>
            </div>}
            {p.options}
          </PopoverContent>
        </Popover>
      </div>
      {!locked&&p.alertConfirmation&&<p className="sr-only">{p.alertConfirmation}</p>}
      <p className="sr-only" role="status" data-testid="text-alert-confirmation">{p.alertConfirmation}</p>
    </header>

    <div ref={pane} className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      onScroll={e=>{const el=e.currentTarget;nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;}}
      data-testid="pane-messages">
      <div className="mt-col flex min-h-full flex-col px-4 py-3 sm:px-6">
        <section className="mt-introduction" aria-labelledby="why-heading" data-testid="introduction-dropdown">
          <button type="button" className="mt-introduction-toggle"
            aria-expanded={open} aria-controls="why-body" onClick={()=>setOpen(o=>!o)} data-testid="button-toggle-why">
            <span>
              <span id="why-heading" className="eyebrow text-ink-2">Why you were introduced</span>
              <span className="mt-introduction-summary" data-testid="text-introduction-summary">{summary}</span>
            </span>
            <ChevronDown size={17} aria-hidden className={cn('shrink-0 text-ink-2 transition-transform duration-200',open&&'rotate-180')}/>
          </button>
          {open&&<div id="why-body" className="mt-introduction-body">
            {knownRoles&&<div className="mt-introduction-entries">
              {thread.dream&&<Quote label={`Dreamer · ${dreamer}`} text={thread.dream}/>}
              {thread.give&&<Quote label={`Giver · ${giver}`} text={thread.give}/>}
            </div>}
            {!knownRoles&&<p className="text-sm text-ink-2">Only the original, shared match details are shown here.</p>}
          </div>}
        </section>
        {p.cursor&&<div className="flex justify-center"><button type="button" className="tlink my-2 min-h-[44px] text-[14px]" disabled={p.historyLoading} onClick={loadOlder} data-testid="button-load-older">{p.historyLoading?'Loading earlier messages':'Load earlier messages'}</button></div>}
        {p.error&&<div className="my-2 rounded-xl bg-paper-2 px-4 py-3 text-[14px]" role="alert">{p.error} <button type="button" className="tlink ml-1 min-h-[44px]" onClick={p.retryLoading} data-testid="button-retry-loading">Try again</button></div>}
        {p.initialLoading&&!hasMessages&&<div className="space-y-3 py-3" role="status">
          <p className="sr-only">Loading messages…</p>
          <div className="h-10 w-2/3 animate-pulse rounded-2xl bg-paper-3"/><div className="ml-auto h-10 w-1/2 animate-pulse rounded-2xl bg-paper-3"/><div className="h-10 w-2/5 animate-pulse rounded-2xl bg-paper-3"/>
        </div>}
        {locked&&<div className="my-3 rounded-xl bg-paper-2 p-4" role="status">
          <p className="text-[15px]">{thread.blocked?'This conversation is closed.':thread.declined?'An introduction was declined. Messaging is locked.':thread.accepted?`Waiting for ${first} to accept.`:'Review this introduction. Messages open once you both accept.'}</p>
          {!thread.blocked&&!thread.declined&&!thread.accepted&&<button type="button" className="btn btn-ink mt-3" disabled={p.busy} onClick={p.accept} data-testid="button-accept">Accept introduction</button>}
        </div>}
        {!p.initialLoading&&!hasMessages&&!locked&&<p className="py-3 text-[13px] text-ink-2">{thread.host??'Your host'} introduced you. Nothing here yet.</p>}
        <div className="mt-auto pt-3" role="log" aria-label={`Conversation with ${thread.name}`} aria-live="polite" aria-relevant="additions">
          {messages.map(m=><div key={m.id} className={cn('my-2.5 flex flex-col',m.from==='me'?'items-end':'items-start')} data-testid={`message-${m.id}`}>
            <p className={cn('max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-[15px] text-ink',m.from==='me'?'rounded-br-md bg-[var(--dream-purple-soft)]':'rounded-bl-md bg-paper-2',m.pending&&'opacity-70')}><PlainMessage text={m.text}/></p>
            <span className="mt-1 text-[12px] text-ink-2">{m.pending?'Sending':<time dateTime={m.at} title={new Date(m.at).toLocaleString()}>{new Date(m.at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}</time>}</span>
          </div>)}
        </div>
      </div>
    </div>

    <form className="shrink-0 border-t border-line bg-paper pb-[calc(10px+env(safe-area-inset-bottom))] pt-2.5" data-tour="messages-composer" data-testid="messages-composer" onSubmit={e=>{e.preventDefault();if(canSend)p.onSend();}}>
      <div className="mt-col px-4 sm:px-6" data-tour="composer">
        {p.suggested&&!hasMessages&&!locked&&<p id="suggest-help" className="mb-1.5 text-[12px] text-ink-2">A first message to get you started. Edit it or write your own.</p>}
        <p className="mt-privacy" data-tour="messages-privacy" data-testid="messages-privacy"><Lock size={12} aria-hidden/>Private. Only you and {first} can read this.</p>
        <label className="sr-only" htmlFor="live-thread-composer">Message {thread.name}</label>
        <div className="flex items-end gap-2">
          <textarea id="live-thread-composer" className="field block max-h-[30dvh] min-h-[48px] flex-1" rows={2} maxLength={2000} disabled={locked||p.busy}
            value={p.text} onChange={e=>p.onText(e.target.value)} aria-describedby={p.suggested&&!hasMessages?'suggest-help composer-help':'composer-help'}
            onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.keyCode!==229){e.preventDefault();if(canSend)p.onSend();}}}
            placeholder={locked?'Messaging is locked':`Message ${first}`} data-testid="input-composer" data-tour="guide-composer"/>
          <button type="submit" className={cn('btn shrink-0',canSend?'btn-accent':'btn-outline')} style={canSend?{background:'var(--dream-purple)'}:undefined} disabled={!canSend} data-testid="button-send">{p.sending?'Sending':'Send'}</button>
        </div>
        <p id="composer-help" className="sr-only">Enter to send. Shift+Enter for a new line.</p>
      </div>
    </form>
  </div>;
}

export default LiveThreadView;
