import {useEffect,useState} from 'react';
import type {DreamEvent} from '@/data/types';
import {useStore} from '@/lib/store';
import {liveEnabled} from '@/lib/live/client';
import {editableEvent,eventDateLabel,eventInitials,fileDataUrl,saveEventBranding,savedEventLogo} from '@/lib/live/event-branding';
import {EventDetailsFields,EventDetailsPreview,EventLogoField,useLogoPreview} from './EventDetailsFields';
import { colivingDemo } from '@/lib/runtime-mode';

export default function EventDetailsSettings({event}:{event:DreamEvent}){
  const {state,refresh,commit}=useStore();
  const [origin,setOrigin]=useState(()=>editableEvent(event));
  const [draft,setDraft]=useState(origin);
  const [logo,setLogo]=useState<File|null>();
  const [path,setPath]=useState(event.eventLogoPath);
  const [working,setWorking]=useState(false);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const logoPreview=useLogoPreview(logo);
  const changed=JSON.stringify(draft)!==JSON.stringify(origin);
  const dirty=changed||logo!==undefined;
  useEffect(()=>{
    if(dirty||working)return;
    const latest=editableEvent(event);
    setOrigin(latest);setDraft(latest);setPath(event.eventLogoPath);
  },[event.name,event.host,event.hostLine,event.location,event.eventDate,event.dateOverride,event.dateLabel,event.eventLogoPath]); // keep in-flight drafts intact
  const image=logo===null?undefined:logoPreview??savedEventLogo(path)??(!liveEnabled?event.iconImage??event.logoImage:undefined);
  const save=async()=>{
    if(!dirty||working)return;
    setWorking(true);setNotice('');setError('');
    try{
      if(liveEnabled){
        const saved=await saveEventBranding(event.id,state.capture?.userId,changed?draft:undefined,logo);
        setOrigin(editableEvent(saved));setDraft(editableEvent(saved));setPath(saved.eventLogoPath);
        // The write is confirmed even if refreshing the rest of the dashboard fails.
        await refresh().catch(()=>undefined);
      }else{
        const logoImage=logo?await fileDataUrl(logo):undefined;
        await commit(store=>({...store,eventPatches:{...store.eventPatches,[event.id]:{
          ...store.eventPatches[event.id],...draft,dateLabel:eventDateLabel(draft.eventDate,draft.dateOverride),
          logoText:draft.name===event.name?event.logoText:eventInitials(draft.name),
          ...(logo===undefined?{}:{logoImage,iconImage:logoImage}),
        }}}));
        setOrigin(draft);
      }
      setLogo(undefined);setNotice(colivingDemo?'Community settings saved.':'Event settings saved.');
    }catch(err){setError(err instanceof Error?err.message:'Could not save the event. Please try again.');}
    finally{setWorking(false);}
  };
  return <section className="space-y-5" aria-labelledby="event-details-title">
    <header>
      <p className="eyebrow">Settings / Branding</p>
      <h2 id="event-details-title" className="h3 mt-2">{colivingDemo?'Community':'Event'} details and logo</h2>
      <p className="mt-2 text-[14px] text-ink-muted">Update what {colivingDemo?'residents':'guests'} see without changing the invite link.</p>
    </header>
    <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
      <form className="card card-lg flex min-w-0 flex-col gap-5 p-6 sm:p-8" onSubmit={e=>{e.preventDefault();void save();}}>
        <EventDetailsFields value={draft} set={setDraft} locked={working} />
        <EventLogoField visible={!!image||!!logo} onChange={setLogo} onError={setError} disabled={working} />
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-5">
          <button className="btn btn-outline" type="button" disabled={!dirty||working} onClick={()=>{setDraft(origin);setLogo(undefined);setError('');setNotice('');}}>Discard</button>
          <button className="btn btn-ink" type="submit" disabled={!dirty||working||draft.name.trim().length<3||draft.host.trim().length<3}>
            {working?'Saving…':`Save ${colivingDemo?'community':'event'} details`}
          </button>
        </div>
        {error&&<p className="text-[13px] text-red-800" role="alert">{error}</p>}
        {notice&&<p className="caption" role="status">{notice}</p>}
      </form>
      <EventDetailsPreview event={event} value={draft} image={image} />
    </div>
  </section>;
}
