import {useEffect,useState} from 'react';
import {Check,Copy} from 'lucide-react';
import {cn} from '@/lib/utils';

export const introductionLabels=(direction:'help-you'|'help-other',first:string)=>direction==='help-other'
  ?{dream:`${first}'s Dream`,give:'Your Give'}
  :{dream:'Your Dream',give:`${first}'s Give`};

export function EmailChip({email,className}:{email:string;className?:string}){
  const [status,setStatus]=useState<'idle'|'copied'|'failed'>('idle');
  useEffect(()=>{
    if(status==='idle')return;
    const timer=window.setTimeout(()=>setStatus('idle'),2000);
    return()=>window.clearTimeout(timer);
  },[status]);
  async function copy(){
    try{await navigator.clipboard.writeText(email);setStatus('copied');}
    catch{setStatus('failed');}
  }
  return <div className={cn('relative min-w-0',className)}>
    <button type="button" onClick={()=>void copy()} className="chip min-h-[40px] w-full px-3 py-1 text-[13px]" aria-label={`Copy email address ${email}`} title={email} data-testid="button-copy-email">
      {status==='copied'?<Check size={14} aria-hidden className="shrink-0"/>:<Copy size={14} aria-hidden className="shrink-0"/>}
      <span className="min-w-0 select-text truncate">{status==='copied'?'Copied':email}</span>
    </button>
    <span className={status==='failed'?'caption absolute right-0 top-full z-10 mt-1 w-max max-w-[80vw] rounded-lg bg-paper-2 px-2 py-1 shadow':'sr-only'} role="status">
      {status==='copied'?'Email address copied.':status==='failed'?'Could not copy the email address.':''}
    </span>
  </div>;
}
