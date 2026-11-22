import {useCallback,useEffect,useRef,useState} from 'react';
import {captureRequest} from './data';
import {watchConversations} from './messaging-realtime';
export interface LiveThread {
  id:string;personId:string;name:string;eventId:string;eventName:string;reason:string;
  accepted:boolean;unlocked:boolean;blocked:boolean;declined:boolean;
  messages:{id:string;from:'me'|'them';text:string;at:string}[];
  notifications:{id:string;kind:string;status:string;failure:string|null}[];
  matchId?:string;conversation?:boolean;lastMessageAt?:string;lastPreview?:string;unread?:number;
  host?:string;dream?:string;give?:string;
  direction?:'help-you'|'help-other';email?:string|null;
}
export interface Inbox {threads:LiveThread[];preferences:{introductions:boolean;messages:boolean};emailConfigured:boolean;smsAvailable:false}
const empty:Inbox={threads:[],preferences:{introductions:false,messages:false},emailConfigured:false,smsAvailable:false};
export function useCommunications(accountId?:string) {
  const [data,setData]=useState(empty),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const generation=useRef(0),owner=useRef(accountId),mutation=useRef(false),mutationError=useRef(false);
  owner.current=accountId;
  const refresh=useCallback(async()=>{
    if(!accountId)return;
    const n=++generation.current;
    try{
      const [result,threads]=await Promise.all([
        captureRequest<Inbox>('communications',{operation:'inbox'},accountId),
        captureRequest<LiveThread[]>('conversations',{},accountId),
      ]);
      const matchIds=new Set(threads.map(t=>t.matchId));
      result.threads=[...threads.map(t=>({...t,conversation:true})),
        ...result.threads.filter(t=>!matchIds.has(t.id)).map(t=>({...t,matchId:t.id}))];
      if(n===generation.current&&owner.current===accountId){setData(result);if(!mutationError.current)setError('');}
    }catch(e){if(n===generation.current&&owner.current===accountId)setError(e instanceof Error?e.message:'Could not load conversations');}
    finally{if(n===generation.current&&owner.current===accountId)setLoading(false);}
  },[accountId]);
  useEffect(()=>{
    setData(empty);setLoading(true);setError('');mutationError.current=false;
    void refresh();const stop=watchConversations(()=>void refresh());
    return()=>{stop();generation.current++;};
  },[refresh]);
  const act=async(payload:Record<string,unknown>,response?:{id:string;accept:boolean})=>{
    if(mutation.current) return false;
    mutation.current=true;setBusy(true);setError('');mutationError.current=false;
    try{
      await captureRequest(response?'respond':'communications',response??payload,accountId);
      if(owner.current!==accountId)return false;
      if(payload.operation==='preferences'&&typeof payload.messages==='boolean'&&typeof payload.introductions==='boolean'){
        const preferences={messages:payload.messages,introductions:payload.introductions};
        setData(old=>({...old,preferences}));
      }
      await refresh();return true;
    }catch(e){if(owner.current===accountId){mutationError.current=true;setError(e instanceof Error?e.message:'Could not save. Your message has not been cleared.');}return false;}
    finally{mutation.current=false;if(owner.current===accountId)setBusy(false);}
  };
  return {data,error,loading,busy,act,refresh};
}

export function useUnreadTotal(accountId?:string){
  const [count,setCount]=useState(0);
  useEffect(()=>{
    setCount(0);if(!accountId)return;
    let active=true,request=0;
    const refresh=()=>{const n=++request;void captureRequest<LiveThread[]>('conversations',{},accountId)
      .then(rows=>{if(active&&n===request)setCount(rows.reduce((sum,row)=>sum+(row.unread??0),0));}).catch(()=>undefined);};
    refresh();const stop=watchConversations(refresh);
    return()=>{active=false;stop();};
  },[accountId]);
  return count;
}
