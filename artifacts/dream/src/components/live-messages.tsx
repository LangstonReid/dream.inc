import {useEffect,useRef,useState} from 'react';
import {Link,useNavigate,useParams} from 'react-router-dom';
import {PortalShell,NoProfile,usePortal} from './attendee/portal-shell';
import {Avatar,Page} from './dream';
import {useCommunications,type LiveThread} from '@/lib/live/communications';
import {timeAgo} from '@/lib/selectors';
import {cn} from '@/lib/utils';
import {useLiveThread} from '@/lib/live/thread';

function PlainMessage({text}:{text:string}){
  return <>{text.split(/(https?:\/\/[^\s<>]+)/g).map((part,i)=>/^https?:\/\//i.test(part)
    ?<a key={i} className="underline break-all" href={part} target="_blank" rel="noopener noreferrer">{part}</a>:part)}</>;
}

function Conversation({thread,busy,act}:{thread:LiveThread;busy:boolean;act:ReturnType<typeof useCommunications>['act']}) {
  const [text,setText]=useState(''),[reason,setReason]=useState(''),[reporting,setReporting]=useState(false);
  const [sending,setSending]=useState(false);
  const {account}=usePortal();
  const live=useLiveThread(thread.conversation?thread.id:undefined,account?.id);
  const end=useRef<HTMLDivElement>(null);
  useEffect(()=>{end.current?.scrollIntoView({block:'nearest'});},[live.messages.at(-1)?.id]);
  const retry=useRef<{text:string;clientId:string}|null>(null);
  const send=async()=>{
    const body=text.trim();if(!body||busy||sending)return;
    const attempt=retry.current?.text===body?retry.current:{text:body,clientId:crypto.randomUUID()};
    retry.current=attempt;
    setSending(true);
    try{if(await live.send(body,attempt.clientId)){setText(old=>old.trim()===body?'':old);retry.current=null;}}
    finally{setSending(false);}
  };
  return <div className="flex h-full min-h-0 flex-col">
    <header className="flex items-center gap-3 border-b border-line px-5 py-4">
      <Link to="/messages" className="tlink lg:hidden">Back</Link><Avatar name={thread.name} size={40}/>
      <div><p className="person-name">{thread.name}</p><p className="caption">{thread.eventName}{thread.conversation?` · ${live.connection}`:''}</p></div>
    </header>
    <div className="flex-1 overflow-y-auto p-5">
      <div className="card p-4"><p className="eyebrow">Why you were introduced</p><p className="mt-2 text-[15px]">{thread.reason}</p></div>
      {live.error&&<p className="my-3 text-[14px]" role="alert">{live.error}</p>}
      {thread.conversation&&live.messages.length===0&&<div className="my-5 rounded-xl bg-paper-2 p-4">
        <p>{thread.host??'Your host'} introduced you. Say hello.</p>
        {thread.dream&&<p className="mt-3 text-[14px]"><strong>Dream:</strong> {thread.dream}</p>}
        {thread.give&&<p className="mt-2 text-[14px]"><strong>Give:</strong> {thread.give}</p>}
      </div>}
      {live.cursor&&<button className="tlink my-3" disabled={live.loading} onClick={()=>void live.older()}>{live.loading?'Loading…':'Load older messages'}</button>}
      {!thread.unlocked&&<div className="my-4 rounded-xl bg-paper-2 p-4" role="status">
        <p>{thread.blocked?'This conversation is closed.':thread.declined?'An introduction was declined. Messaging is locked.':thread.accepted?'Waiting for the other member to accept.':'Review this introduction. Messages open only after both members accept.'}</p>
        {!thread.blocked&&!thread.accepted&&<button className="btn btn-ink mt-3" disabled={busy} onClick={()=>void act({}, {id:thread.matchId??thread.id,accept:true})}>Accept introduction</button>}
      </div>}
      {live.messages.map(msg=><div key={msg.id} className={cn('my-3 flex flex-col',msg.from==='me'?'items-end':'items-start')}>
        <p className={cn('max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3',msg.from==='me'?'bg-accent-soft':'bg-paper-2')}><PlainMessage text={msg.text}/></p>
        <span className="caption mt-1">{msg.pending?'Sending… · ':msg.from==='me'?'Saved · ':''}{timeAgo(msg.at)}</span>
      </div>)}
      <div ref={end}/>
      <div className="mt-5 flex flex-wrap gap-2">
        {!thread.blocked&&<><button className="btn btn-outline btn-sm" disabled={busy} onClick={()=>void act({}, {id:thread.matchId??thread.id,accept:false})}>Decline / withdraw consent</button>
          <button className="btn btn-outline btn-sm" disabled={busy} onClick={()=>void act({operation:'block',matchId:thread.matchId??thread.id})}>Block conversation</button></>}
        <button className="btn btn-ghost btn-sm" onClick={()=>setReporting(!reporting)}>Report to organizer</button>
      </div>
      {reporting&&<form className="mt-4" onSubmit={e=>{e.preventDefault();void act({operation:'report',matchId:thread.matchId??thread.id,reason}).then(ok=>{if(ok){setReason('');setReporting(false);}});}}>
        <label className="label" htmlFor="report-reason">What should the organizer review?</label>
        <textarea id="report-reason" className="field" value={reason} onChange={e=>setReason(e.target.value)} minLength={3} maxLength={2000} required/>
        <p className="caption mt-2">Reporting also blocks this conversation. Your reason is shared only with authorized community organizers.</p>
        <button className="btn btn-ink mt-3" disabled={busy||reason.trim().length<3}>Report and block</button>
      </form>}
      {thread.notifications.length>0&&<details className="mt-5 text-[13px] text-ink-muted"><summary>Email notification status</summary>
        {thread.notifications.map(n=><p className="mt-1" key={n.id}>{n.kind}: {n.status==='submitted'?'Submitted to email provider; inbox delivery not confirmed':n.status}{n.failure?`: ${n.failure}`:''}
          {n.status==='failed'&&<button className="tlink ml-2" disabled={busy} onClick={()=>void act({operation:'retry_notification',notificationId:n.id})}>Retry email</button>}</p>)}
      </details>}
    </div>
    <form className="border-t border-line p-4" onSubmit={e=>{e.preventDefault();void send();}}>
      <label className="sr-only" htmlFor="live-composer">Message {thread.name}</label>
      <textarea id="live-composer" className="field" rows={3} maxLength={2000} disabled={!thread.unlocked||busy} value={text} onChange={e=>setText(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}}
        placeholder={thread.unlocked?'Write a message':'Messaging is locked'}/>
      <button className="btn btn-ink mt-2" disabled={!thread.unlocked||busy||sending||!text.trim()}>{sending?'Sending…':'Send message'}</button>
      <p className="caption mt-2">Enter to send. Shift+Enter for a new line. Up to 2,000 characters. Email alerts depend on your preferences.</p>
    </form>
  </div>;
}
export function LiveMessages() {
  const {id}=useParams();
  const nav=useNavigate();
  const {account,event}=usePortal();
  const {data,error,loading,busy,act,refresh}=useCommunications(account?.id);
  const active=data.threads.find(t=>t.id===id||t.matchId===id);
  useEffect(()=>{if(active?.conversation&&active.id!==id)nav(`/messages/${active.id}`,{replace:true});},[active?.id,active?.conversation,id,nav]);
  if(!account||!event)return <NoProfile/>;
  return <PortalShell event={event} bare hideMobileTabs={!!id}>
    <Page>
      {error&&<div className="border-b border-line p-4" role="alert">{error}<button className="tlink ml-3" onClick={()=>void refresh()}>Retry loading</button></div>}
      <div className="lg:grid lg:h-[100dvh] lg:grid-cols-[45%_55%]">
        <section className={cn('border-line lg:overflow-y-auto lg:border-r',id&&'hidden lg:block')}>
          <div className="p-6"><p className="eyebrow">Messages</p><h1 className="h2 mt-3">Your <em>introductions.</em></h1>
            <fieldset className="mt-5 space-y-2" disabled={busy||loading}>
              <legend className="label">Email notifications (optional)</legend>
              <label className="flex gap-2"><input type="checkbox" checked={data.preferences.introductions} onChange={e=>void act({operation:'preferences',...data.preferences,introductions:e.target.checked})}/>New introductions</label>
              <label className="flex gap-2"><input type="checkbox" checked={data.preferences.messages} onChange={e=>void act({operation:'preferences',...data.preferences,messages:e.target.checked})}/>New messages</label>
            </fieldset>
            {!loading&&!data.emailConfigured&&<p className="caption mt-2">Email delivery unavailable: a verified sender must be configured. Preferences can still be saved.</p>}
            <p className="caption mt-2">Text notifications unavailable: no text delivery service is connected.</p>
          </div>
          {loading?<p className="p-6" role="status">Loading introductions…</p>:!data.threads.length?<p className="p-6">No introductions yet. Accepted organizer suggestions appear here for both members.</p>:
            <ul className="divide-y divide-line">{data.threads.map(t=><li key={t.id}><Link to={`/messages/${t.id}`} className={cn('row-hover block p-5',id===t.id&&'bg-paper-2')}><div className="flex items-center justify-between gap-2"><p className="person-name">{t.name}</p>{!!t.unread&&<span className="rounded-full bg-accent px-2 text-[12px] text-accent-foreground" aria-label={`${t.unread} unread messages`}>{t.unread}</span>}</div><p className="caption truncate">{t.lastPreview??(t.blocked?'Closed':t.unlocked?'Conversation open':t.accepted?'Waiting for consent':'Introduction to review')}</p>{t.lastMessageAt&&<p className="caption mt-1">{timeAgo(t.lastMessageAt)}</p>}</Link></li>)}</ul>}
        </section>
        <section className={cn('min-h-0',!id?'hidden lg:block':'h-[calc(100dvh-56px)] lg:h-[100dvh]')}>
          {active?<Conversation key={active.id} thread={active} busy={busy} act={act}/>:<p className="p-8">{id?'Conversation unavailable or still loading.':'Choose an introduction to review or a conversation to continue.'}</p>}
        </section>
      </div>
    </Page>
  </PortalShell>;
}
