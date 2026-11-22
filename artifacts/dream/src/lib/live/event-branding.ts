import { requireSupabase, liveEnabled } from './client';
import type { DreamEvent } from '@/data/types';

export type EditableEvent = {name:string;host:string;hostLine:string;location:string;eventDate:string;dateOverride:string};
const logoPattern=/^(?:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\/){2}[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.png$/;
export function savedEventLogo(path: string | undefined) {
  const url=import.meta.env.VITE_SUPABASE_URL;
  return path&&url&&logoPattern.test(path)
    ? new URL(`/storage/v1/object/public/event-logos/${path}`,url).href
    : undefined;
}
export function eventDateLabel(date:string,label:string) {
  return label.trim()||(date
    ? new Intl.DateTimeFormat('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(`${date}T00:00:00Z`))
    : 'Date to be announced');
}
export const eventInitials=(name:string)=>name.trim().split(/\s+/).slice(0,2).map(word=>word[0]?.toUpperCase()??'').join('')||'D';
export function editableEvent(event?:DreamEvent):EditableEvent{
  return {name:event?.name??'',host:event?.host??'',hostLine:event?.hostLine??'',location:event?.location??'',
    eventDate:event?.eventDate??'',
    dateOverride:event?.dateOverride??(event&&event.eventDate===undefined&&event.dateLabel!=='Date to be announced'?event.dateLabel:'')};
}
export function validateLogo(file:File){
  return ['image/png','image/jpeg','image/webp'].includes(file.type)&&file.size>0&&file.size<=2*1024*1024;
}
export const fileDataUrl=(file:File)=>new Promise<string>((ok,no)=>{
  const reader=new FileReader();
  reader.onload=()=>ok(String(reader.result));reader.onerror=no;
  reader.readAsDataURL(file);
});
export async function saveEventBranding(eventId:string,expectedUser:string|null|undefined,details?:EditableEvent,logo?:File|null){
  if(!liveEnabled||!expectedUser)throw Error('Sign in as an organizer to make changes.');
  const auth=requireSupabase().auth;
  const payload={eventId,details,logo:logo? (await fileDataUrl(logo)).split(',')[1]:logo};
  const {data:{session}}=await auth.getSession();
  if(!session||session.user.id!==expectedUser)throw Error('Your sign-in has changed. Sign in again to save.');
  const response=await fetch(`${import.meta.env.BASE_URL.replace(/\/$/,'')}/api/event-branding`,{
    method:'POST',headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify(payload),
  });
  const result=await response.json().catch(()=>null);
  if(!response.ok||!result?.data)throw Error(result?.error??'Could not save the event. Please try again.');
  const current=(await auth.getSession()).data.session;
  if(current?.user.id!==expectedUser)throw Error('Your sign-in has changed. Sign in again to see the saved event.');
  return result.data as DreamEvent;
}
