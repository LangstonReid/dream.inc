import {useSyncExternalStore} from 'react';
type Pin={scope:string;ids:string[]};
let current:Pin|null=null;
const subscribers=new Set<()=>void>();
export function pinGuideRows(scope:string,ids:string[]){
  if(current?.scope===scope&&JSON.stringify(current.ids)===JSON.stringify(ids))return;
  current={scope,ids};subscribers.forEach(f=>f());
}
export function clearGuideRows(){
  if(typeof document!=='undefined')document.querySelectorAll<HTMLElement>('[data-guide-locked]').forEach(el=>{el.style.removeProperty('min-height');delete el.dataset.guideLocked;});
  if(!current)return;current=null;subscribers.forEach(f=>f());
}
export function useGuideRowOrder(scope:string){
  const pin=useSyncExternalStore(f=>{subscribers.add(f);return()=>{subscribers.delete(f);};},()=>current,()=>null);
  return pin?.scope===scope?pin.ids:null;
}
