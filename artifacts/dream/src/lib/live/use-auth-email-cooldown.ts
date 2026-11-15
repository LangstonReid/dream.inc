import { useEffect, useState } from 'react';
import { authEmailDeadline, recordAuthEmailRequest } from './auth-flow';

export function useAuthEmailCooldown() {
  const [deadline,setDeadline]=useState(authEmailDeadline);
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    const update=()=>{setDeadline(authEmailDeadline());setNow(Date.now());};
    const timer=window.setInterval(()=>setNow(Date.now()),1000);
    window.addEventListener('storage',update);
    return()=>{window.clearInterval(timer);window.removeEventListener('storage',update);};
  },[]);
  return {
    remaining:Math.max(0,Math.ceil((deadline-now)/1000)),
    blocked:()=>{
      const until=authEmailDeadline();
      if(until<=Date.now())return false;
      setDeadline(until);setNow(Date.now());return true;
    },
    requested:()=>{setDeadline(recordAuthEmailRequest());setNow(Date.now());},
  };
}
