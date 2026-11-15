import {useCallback,useEffect,useRef,useState} from 'react';
import {captureRequest} from './data';
export interface LiveThread {
  id:string;personId:string;name:string;eventId:string;eventName:string;reason:string;
  accepted:boolean;unlocked:boolean;blocked:boolean;declined:boolean;
  messages:{id:string;from:'me'|'them';text:string;at:string}[];
  notifications:{id:string;kind:string;status:string;failure:string|null}[];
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
      const result=await captureRequest<Inbox>('communications',{operation:'inbox'},accountId);
      if(n===generation.current&&owner.current===accountId){setData(result);if(!mutationError.current)setError('');}
    }catch(e){if(n===generation.current&&owner.current===accountId)setError(e instanceof Error?e.message:'Could not load conversations');}
    finally{if(n===generation.current&&owner.current===accountId)setLoading(false);}
  },[accountId]);
  useEffect(()=>{
    setData(empty);setLoading(true);setError('');mutationError.current=false;
    void refresh();const timer=window.setInterval(()=>void refresh(),5000);
    return()=>{window.clearInterval(timer);generation.current++;};
  },[refresh]);
  const act=async(payload:Record<string,unknown>,response?:{id:string;accept:boolean})=>{
    if(mutation.current) return false;
    mutation.current=true;setBusy(true);setError('');mutationError.current=false;
    try{
      await captureRequest(response?'respond':'communications',response??payload,accountId);
      if(owner.current!==accountId)return false;
      await refresh();return true;
    }catch(e){if(owner.current===accountId){mutationError.current=true;setError(e instanceof Error?e.message:'Could not save. Your message has not been cleared.');}return false;}
    finally{mutation.current=false;if(owner.current===accountId)setBusy(false);}
  };
  return {data,error,loading,busy,act,refresh};
}
