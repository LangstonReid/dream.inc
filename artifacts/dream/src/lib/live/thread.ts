import {useCallback,useEffect,useRef,useState} from 'react';
import {captureRequest} from './data';
import {supabase} from './client';
import {messagesChanged} from './messaging-realtime';
import {useFocusedRead} from '../messages-inbox-state';
export interface ThreadMessage {id:string;clientId?:string;from:'me'|'them';text:string;at:string;pending?:boolean}
interface Page {messages:ThreadMessage[];nextCursor:string|null}
const ordered=(rows:ThreadMessage[])=>[...new Map(rows.map(row=>[row.id,row])).values()]
  .sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)||a.id.localeCompare(b.id));
export function useLiveThread(conversationId:string|undefined,accountId:string|undefined){
  const [messages,setMessages]=useState<ThreadMessage[]>([]),[cursor,setCursor]=useState<string|null>(null);
  const [error,setError]=useState(''),[connection,setConnection]=useState('Connecting…');
  const [loading,setLoading]=useState(false),[ready,setReady]=useState(false);
  const epoch=useRef(0),current=useRef(conversationId),rows=useRef<ThreadMessage[]>([]),reading=useRef('');
  const cursorLoaded=useRef(false),refreshSequence=useRef(0);
  current.current=conversationId;
  const refresh=useCallback(async()=>{
    if(!conversationId||!accountId)return;
    const n=epoch.current;
    const sequence=++refreshSequence.current;
    try{
      const page=await captureRequest<Page>('messages',{conversationId},accountId);
      if(n!==epoch.current||sequence!==refreshSequence.current||current.current!==conversationId)return;
      const delivered=new Set(page.messages.map(m=>m.clientId));
      setMessages(old=>ordered([...old.filter(m=>!m.pending||!delivered.has(m.clientId)),...page.messages]));
      if(!cursorLoaded.current){setCursor(page.nextCursor);cursorLoaded.current=true;}setError('');
    }catch{if(n===epoch.current&&sequence===refreshSequence.current)setError('Could not load messages.');}
    finally{if(n===epoch.current&&sequence===refreshSequence.current)setReady(true);}
  },[conversationId,accountId]);
  const markRead=useCallback(async()=>{
    if(!conversationId||!accountId||document.visibilityState!=='visible'||!document.hasFocus())return;
    const last=rows.current.filter(m=>!m.pending).at(-1);if(!last||reading.current===last.id)return;
    reading.current=last.id;
    try{await captureRequest('mark-read',{conversationId,messageId:last.id},accountId);messagesChanged();}
    catch{reading.current='';}
  },[conversationId,accountId]);
  rows.current=messages;
  useFocusedRead(conversationId,ready&&!!conversationId,markRead,messages);
  useEffect(()=>{
    epoch.current++;setMessages([]);rows.current=[];setCursor(null);cursorLoaded.current=false;setError('');reading.current='';setLoading(false);setReady(false);setConnection('Connecting…');
    if(!conversationId||!accountId)return;
    void refresh();
    const channel=supabase?.channel(`thread-${conversationId}-${crypto.randomUUID()}`)
      .on('postgres_changes',{event:'*',schema:'public',table:'conversation_messages',filter:`conversation_id=eq.${conversationId}`},
        payload=>{
          if(payload.eventType==='UPDATE'){
            const updated=payload.new as {id?:string;body?:string};
            if(updated.id&&typeof updated.body==='string')setMessages(old=>old.map(m=>m.id===updated.id?{...m,text:updated.body!}:m));
          }
          void refresh();messagesChanged();
        })
      .subscribe(status=>{
        if(status==='SUBSCRIBED'){setConnection('Live');void refresh();}
        else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED')setConnection('Reconnecting…');
      });
    const focus=()=>{void refresh();};
    window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);
    const timer=window.setInterval(()=>void refresh(),15000);
    return()=>{epoch.current++;if(channel)void supabase?.removeChannel(channel);window.clearInterval(timer);
      window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);};
  },[conversationId,accountId,refresh,markRead]);
  const send=async(text:string,clientId:string)=>{
    if(!conversationId||!accountId)return false;
    const n=epoch.current;
    const pending:ThreadMessage={id:clientId,clientId,from:'me',text,at:new Date().toISOString(),pending:true};
    setMessages(old=>ordered([...old.filter(m=>m.id!==clientId),pending]));
    try{
      const message=await captureRequest<ThreadMessage>('send',{conversationId,text,clientId},accountId);
      if(n===epoch.current){setMessages(old=>ordered([...old.filter(m=>m.id!==clientId),message]));setError('');messagesChanged();}
      return true;
    }catch(e){
      if(n===epoch.current){setMessages(old=>old.filter(m=>m.id!==clientId));setError(e instanceof Error?e.message:'Could not send. Your draft is still here.');}
      return false;
    }
  };
  const older=async()=>{
    if(!conversationId||!cursor||loading)return;const n=epoch.current;setLoading(true);
    try{const page=await captureRequest<Page>('messages',{conversationId,cursor},accountId);
      if(n===epoch.current){setMessages(old=>ordered([...page.messages,...old]));setCursor(page.nextCursor);}}
    catch(e){if(n===epoch.current)setError(e instanceof Error?e.message:'Could not load older messages');}
    finally{if(n===epoch.current)setLoading(false);}
  };
  return {messages,cursor,error,connection,send,older,loading,ready,refresh,markRead};
}
