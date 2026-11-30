import {useEffect,useRef,useState} from 'react';
import {Outlet,useNavigate,useOutletContext,useParams} from 'react-router-dom';
import {NoProfile,PortalShell,usePortal} from '@/components/attendee/portal-shell';
import {LiveThreadView} from '@/components/attendee/live-thread-view';
import {useCommunications,type Inbox,type LiveThread} from '@/lib/live/communications';
import {timeAgo} from '@/lib/selectors';
import {useLiveThread} from '@/lib/live/thread';
import {MessagesInbox} from '@/components/attendee/messages-inbox';
import {defaultInboxThread,type InboxDrafts,type InboxRouteContext} from '@/lib/messages-inbox-state';
import {Bell} from 'lucide-react';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';

type Act=ReturnType<typeof useCommunications>['act'];
interface LiveInboxContext extends InboxRouteContext {
  data:Inbox;busy:boolean;act:Act;accountId:string;drafts:InboxDrafts;
  readRequest?:{id:string;token:string};consumeRead:(token:string)=>void;
}

function Conversation({thread,busy,act,preferences,accountId,drafts,readRequest,consumeRead}:{
  thread:LiveThread;busy:boolean;act:Act;preferences:Inbox['preferences'];accountId:string;
  drafts:InboxDrafts;readRequest?:{id:string;token:string};consumeRead:(token:string)=>void;
}) {
  const nav=useNavigate(),draftKey=`${accountId}:${thread.id}`;
  const [text,setText]=useState(()=>drafts.get(draftKey)??''),[reason,setReason]=useState(''),[reporting,setReporting]=useState(false);
  const [sending,setSending]=useState(false),[suggested,setSuggested]=useState(false),[confirmation,setConfirmation]=useState('');
  const sendingNow=useRef(false),touched=useRef(drafts.has(draftKey)),offered=useRef(false);
  const live=useLiveThread(thread.conversation?thread.id:undefined,accountId);
  useEffect(()=>{
    if(!live.ready||readRequest?.id!==thread.id)return;
    void live.markRead().then(()=>consumeRead(readRequest.token));
  },[live.ready,live.markRead,readRequest,thread.id,consumeRead]);
  const matchId=thread.matchId??thread.id;
  const first=thread.name.trim().split(/\s+/)[0]||'there';
  useEffect(()=>{
    if(!thread.unlocked||!live.ready||live.error||live.messages.length||offered.current||touched.current)return;
    offered.current=true;
    const suggestion=thread.direction==='help-other'
      ? `Hi ${first}, nice to meet you! I'd be happy to share what I know. What would be most helpful to you?`
      : `Hi ${first}, nice to meet you! I'd love to hear more about what you offered. Would you be up for a quick chat?`;
    setText(suggestion);drafts.set(draftKey,suggestion);
    setSuggested(true);
  },[thread.unlocked,thread.direction,live.ready,live.error,live.messages.length,first]);
  const retry=useRef<{text:string;clientId:string}|null>(null);
  const send=async()=>{
    const body=text.trim();if(!body||!thread.unlocked||busy||sendingNow.current)return;
    const attempt=retry.current?.text===body?retry.current:{text:body,clientId:crypto.randomUUID()};
    retry.current=attempt;
    sendingNow.current=true;setSending(true);
    try{if(await live.send(body,attempt.clientId)){if(drafts.get(draftKey)?.trim()===body)drafts.set(draftKey,'');setText(old=>old.trim()===body?'':old);setSuggested(false);retry.current=null;}}
    finally{sendingNow.current=false;setSending(false);}
  };
  const alerts=async(on:boolean)=>{
    setConfirmation('');
    if(await act({operation:'preferences',...preferences,messages:on}))setConfirmation(on?'Email alerts on.':'Email alerts off.');
  };
  const options=<div className="text-[13px] text-ink-muted">
    <p className="eyebrow">Conversation options</p>
    <div className="mt-3 grid gap-2">
      {!thread.blocked&&<>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={()=>void act({}, {id:matchId,accept:false})}>Withdraw consent</button>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={()=>void act({operation:'block',matchId})}>Block conversation</button>
      </>}
      <button type="button" className="btn btn-ghost btn-sm" aria-expanded={reporting} onClick={()=>setReporting(!reporting)}>Report to organizer</button>
    </div>
    {reporting&&<form className="mt-4" onSubmit={e=>{
      e.preventDefault();
      void act({operation:'report',matchId,reason}).then(ok=>{if(ok){setReason('');setReporting(false);}});
    }}>
      <label className="label" htmlFor="report-reason">What should the organizer review?</label>
      <textarea id="report-reason" className="field" value={reason} onChange={e=>setReason(e.target.value)} minLength={3} maxLength={2000} required/>
      <p className="caption mt-2">Reporting also blocks this conversation. Your reason is shared only with authorized community organizers.</p>
      <button className="btn btn-ink mt-3" disabled={busy||reason.trim().length<3}>Report and block</button>
    </form>}
    {thread.notifications.length>0&&<details className="mt-4">
      <summary>Email notification status</summary>
      {thread.notifications.map(n=><p className="mt-1" key={n.id}>{n.kind}: {n.status==='submitted'?'Sent to the email provider; inbox delivery is not confirmed':n.status}{n.failure?`: ${n.failure}`:''}
        {n.status==='failed'&&<button type="button" className="tlink ml-2" disabled={busy} onClick={()=>void act({operation:'retry_notification',notificationId:n.id})}>Retry email</button>}</p>)}
    </details>}
  </div>;
  return <LiveThreadView thread={thread} messages={live.messages} cursor={live.cursor}
    historyLoading={live.loading} initialLoading={!!thread.conversation&&!live.ready} error={live.error}
    retryLoading={()=>void live.refresh()} older={()=>void live.older()} busy={busy} sending={sending}
    text={text} onText={value=>{touched.current=true;drafts.set(draftKey,value);setText(value);}} onSend={()=>void send()} suggested={suggested}
    alerts={preferences.messages} alertConfirmation={confirmation} onAlerts={on=>void alerts(on)}
    accept={()=>void act({}, {id:matchId,accept:true})} options={options} connection={live.connection}
    onBack={()=>nav('/messages')}/>;
}

export function LiveMessages() {
  const {id}=useParams();
  const nav=useNavigate();
  const {account,event}=usePortal();
  const {data,error,loading,busy,act,refresh}=useCommunications(account?.id);
  const drafts=useRef<InboxDrafts>(new Map());
  const [readRequest,setReadRequest]=useState<LiveInboxContext['readRequest']>();
  if(!account||!event)return <NoProfile/>;
  const inboxError=error&&<div className="mx-auto w-full max-w-[680px] border-b border-line px-4 py-3 text-[14px]" role="alert">
    Could not update your conversations.
    <button className="tlink ml-3" onClick={()=>void refresh()}>Try again</button>
  </div>;
  const context:LiveInboxContext={data,busy,act,accountId:account.id,drafts:drafts.current,
    loading,defaultId:defaultInboxThread(data.threads,t=>t.lastMessageAt),
    readRequest,consumeRead:token=>setReadRequest(current=>current?.token===token?undefined:current)};
  return <PortalShell event={event} bare inbox hideMobileTabs={!!id}>
    <MessagesInbox activeId={id} mobileThread={!!id} loading={loading} error={inboxError}
      headerAction={<Popover><PopoverTrigger asChild><button type="button" className="icon-btn h-11 w-11" aria-label="Email notification preferences"><Bell size={17}/></button></PopoverTrigger>
        <PopoverContent align="end" className="messages-inbox-options card w-[280px] p-4"><fieldset disabled={busy||loading} className="space-y-3">
          <legend className="eyebrow mb-3">Email notifications (optional)</legend>
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={data.preferences.introductions} onChange={e=>void act({operation:'preferences',...data.preferences,introductions:e.target.checked})}/>New introductions</label>
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={data.preferences.messages} onChange={e=>void act({operation:'preferences',...data.preferences,messages:e.target.checked})}/>New messages</label>
        </fieldset></PopoverContent></Popover>}
      rows={data.threads.map(t=>({id:t.id,name:t.name,preview:t.lastPreview??(t.blocked?'Closed':t.unlocked?'Conversation open':t.accepted?'Waiting for consent':'Introduction to review'),
        time:t.lastMessageAt?timeAgo(t.lastMessageAt):'New',unread:t.unread}))}
      onSelect={threadId=>{setReadRequest({id:threadId,token:crypto.randomUUID()});nav(`/messages/${threadId}`);}}>
      <Outlet context={context}/>
    </MessagesInbox>
  </PortalShell>;
}

export function LiveMessagesThread(){
  const {id}=useParams(),nav=useNavigate(),context=useOutletContext<LiveInboxContext>();
  const active=context.data.threads.find(t=>t.id===id||t.matchId===id);
  useEffect(()=>{if(active?.conversation&&active.id!==id)nav(`/messages/${active.id}`,{replace:true});},[active?.id,active?.conversation,id,nav]);
  if(!active)return <div className="p-6" role="status">{context.loading
    ? <div className="animate-pulse space-y-4"><div className="h-10 w-1/2 rounded-xl bg-paper-2"/><div className="h-20 w-3/4 rounded-xl bg-paper-2"/><span className="sr-only">Loading conversation</span></div>
    : 'This conversation is not available.'}</div>;
  return <Conversation key={`${context.accountId}:${active.id}`} accountId={context.accountId} thread={active} busy={context.busy}
    act={context.act} preferences={context.data.preferences} drafts={context.drafts} readRequest={context.readRequest} consumeRead={context.consumeRead}/>;
}
