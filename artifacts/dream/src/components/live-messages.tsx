import {useEffect,useRef,useState} from 'react';
import {Link,useNavigate,useParams} from 'react-router-dom';
import {Page} from '@/components/dream';
import {NoProfile,PortalShell,usePortal} from '@/components/attendee/portal-shell';
import {LiveThreadView} from '@/components/attendee/live-thread-view';
import {useCommunications,type Inbox,type LiveThread} from '@/lib/live/communications';
import {timeAgo} from '@/lib/selectors';
import {useLiveThread} from '@/lib/live/thread';

type Act=ReturnType<typeof useCommunications>['act'];

function Conversation({thread,busy,act,preferences,accountId}:{thread:LiveThread;busy:boolean;act:Act;preferences:Inbox['preferences'];accountId:string}) {
  const [text,setText]=useState(''),[reason,setReason]=useState(''),[reporting,setReporting]=useState(false);
  const [sending,setSending]=useState(false),[suggested,setSuggested]=useState(false),[confirmation,setConfirmation]=useState('');
  const sendingNow=useRef(false),touched=useRef(false),offered=useRef(false);
  const live=useLiveThread(thread.conversation?thread.id:undefined,accountId);
  const matchId=thread.matchId??thread.id;
  const first=thread.name.trim().split(/\s+/)[0]||'there';
  useEffect(()=>{
    if(!thread.unlocked||!live.ready||live.error||live.messages.length||offered.current||touched.current)return;
    offered.current=true;
    setText(thread.direction==='help-other'
      ? `Hi ${first}, nice to meet you! I'd be happy to share what I know. What would be most helpful to you?`
      : `Hi ${first}, nice to meet you! I'd love to hear more about what you offered. Would you be up for a quick chat?`);
    setSuggested(true);
  },[thread.unlocked,thread.direction,live.ready,live.error,live.messages.length,first]);
  const retry=useRef<{text:string;clientId:string}|null>(null);
  const send=async()=>{
    const body=text.trim();if(!body||!thread.unlocked||busy||sendingNow.current)return;
    const attempt=retry.current?.text===body?retry.current:{text:body,clientId:crypto.randomUUID()};
    retry.current=attempt;
    sendingNow.current=true;setSending(true);
    try{if(await live.send(body,attempt.clientId)){setText(old=>old.trim()===body?'':old);setSuggested(false);retry.current=null;}}
    finally{sendingNow.current=false;setSending(false);}
  };
  const alerts=async(on:boolean)=>{
    setConfirmation('');
    if(await act({operation:'preferences',...preferences,messages:on}))setConfirmation(on?'Email alerts on.':'Email alerts off.');
  };
  const safety=<details className="text-[13px] text-ink-muted">
    <summary className="tlink w-fit cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-accent">Conversation options</summary>
    <div className="mt-3 flex flex-wrap gap-2">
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
  </details>;
  return <LiveThreadView thread={thread} messages={live.messages} cursor={live.cursor}
    historyLoading={live.loading} initialLoading={!!thread.conversation&&!live.ready} error={live.error}
    retryLoading={()=>void live.refresh()} older={()=>void live.older()} busy={busy} sending={sending}
    text={text} onText={value=>{touched.current=true;setText(value);}} onSend={()=>void send()} suggested={suggested}
    alerts={preferences.messages} alertConfirmation={confirmation} onAlerts={on=>void alerts(on)}
    accept={()=>void act({}, {id:matchId,accept:true})} safety={safety}/>;
}

export function LiveMessages() {
  const {id}=useParams();
  const nav=useNavigate();
  const {account,event}=usePortal();
  const {data,error,loading,busy,act,refresh}=useCommunications(account?.id);
  const active=data.threads.find(t=>t.id===id||t.matchId===id);
  useEffect(()=>{if(active?.conversation&&active.id!==id)nav(`/messages/${active.id}`,{replace:true});},[active?.id,active?.conversation,id,nav]);
  if(!account||!event)return <NoProfile/>;
  const inboxError=error&&<div className="mx-auto w-full max-w-[680px] border-b border-line px-4 py-3 text-[14px]" role="alert">
    {active?'Could not update the conversation.':'Could not load your conversations.'}
    <button className="tlink ml-3" onClick={()=>void refresh()}>Try again</button>
  </div>;
  if(id)return <PortalShell event={event} bare hideMobileTabs>
    <Page>
      {inboxError}
      {active?<Conversation key={`${account.id}:${active.id}`} accountId={account.id} thread={active} busy={busy} act={act} preferences={data.preferences}/>
        : <div className="mx-auto w-full max-w-[680px] p-5">
          <Link to="/matches" className="tlink">Back to Matches</Link>
          {!error&&<p className="mt-5" role="status">{loading?'Loading your conversation…':'This conversation is not available.'}</p>}
        </div>}
    </Page>
  </PortalShell>;
  return <PortalShell event={event} bare>
    <Page>
      {inboxError}
      <section className="mx-auto max-w-[680px] px-5 pb-24 pt-7 lg:pb-8">
        <p className="eyebrow">Messages</p><h1 className="h2 mt-3">Your <em>introductions.</em></h1>
        <fieldset className="mt-5 space-y-2" disabled={busy||loading}>
          <legend className="label">Email notifications (optional)</legend>
          <label className="flex gap-2"><input type="checkbox" checked={data.preferences.introductions} onChange={e=>void act({operation:'preferences',...data.preferences,introductions:e.target.checked})}/>New introductions</label>
          <label className="flex gap-2"><input type="checkbox" checked={data.preferences.messages} onChange={e=>void act({operation:'preferences',...data.preferences,messages:e.target.checked})}/>New messages</label>
        </fieldset>
        {loading?<p className="mt-6" role="status">Loading your introductions…</p>:!data.threads.length&&!error?<p className="mt-6">No introductions yet. When an organizer introduces you, it will appear here.</p>
          :<ul className="mt-6 divide-y divide-line">{data.threads.map(t=><li key={t.id}><Link to={`/messages/${t.id}`} className="row-hover block p-4">
            <div className="flex items-center justify-between gap-2"><p className="person-name">{t.name}</p>
              {!!t.unread&&<span className="rounded-full bg-accent px-2 text-[12px] text-accent-foreground" aria-label={`${t.unread} unread messages`}>{t.unread}</span>}</div>
            <p className="caption truncate">{t.lastPreview??(t.blocked?'Closed':t.unlocked?'Conversation open':t.accepted?'Waiting for consent':'Introduction to review')}</p>
            {t.lastMessageAt&&<p className="caption mt-1">{timeAgo(t.lastMessageAt)}</p>}
          </Link></li>)}</ul>}
      </section>
    </Page>
  </PortalShell>;
}
