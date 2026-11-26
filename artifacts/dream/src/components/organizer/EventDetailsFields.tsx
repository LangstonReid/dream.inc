import { useEffect, useId, useState, type ReactNode } from 'react';
import { Upload } from 'lucide-react';
import { InviteCard } from '@/components/invite-card';
import type { DreamEvent } from '@/data/types';
import {eventDateLabel, eventInitials, validateLogo, type EditableEvent} from '@/lib/live/event-branding';
import { colivingDemo } from '@/lib/runtime-mode';

export function EventDetailsFields({value,set,locked=false}:{value:EditableEvent;set:(v:EditableEvent)=>void;locked?:boolean}){
  const id=useId();
  const field=(key:Exclude<keyof EditableEvent,'hostLine'>,label:string,placeholder:string,maxLength:number,type='text')=>
    <div>
      <label className="label" htmlFor={`${id}-${key}`}>{label}</label>
      <input id={`${id}-${key}`} className="field" type={type} value={value[key]} maxLength={maxLength} data-tour={colivingDemo&&key==='name'?'guide-community-name':undefined}
        min={type==='date'?'1000-01-01':undefined} max={type==='date'?'9999-12-31':undefined}
        onChange={e=>set({...value,[key]:e.target.value})} placeholder={placeholder}
        data-testid={`input-${({name:'event-name',host:'host-name',eventDate:'event-date',dateOverride:'event-date-label',location:'event-location'})[key]}`} />
    </div>;
  return <fieldset disabled={locked} className="flex min-w-0 flex-col gap-5" data-guide-protect={colivingDemo?'true':undefined}>
    {field('name',colivingDemo?'Community name':'Event name',colivingDemo?'Your house or city community':'The Long Table',200)}
    <div className="grid gap-5 sm:grid-cols-2">{field('host',colivingDemo?'Community team contact':'Host name',colivingDemo?'Lena Hart':'Celia Marchetti',100)}{field('eventDate',colivingDemo?'Community date':'Event date','',10,'date')}</div>
    {field('dateOverride','Date label (optional)','For example, Saturday evening or Sample event',100)}
    <p className="caption -mt-3">If you add a label, {colivingDemo?'residents':'guests'} see it instead of the date.</p>
    {field('location','Place',colivingDemo?'Saint-Gilles, Brussels':'Edgartown, Martha’s Vineyard',200)}
    <div>
      <label htmlFor={`${id}-line`} className="label">One line from you to {colivingDemo?'residents':'guests'}</label>
      <textarea id={`${id}-line`} rows={2} maxLength={160} className="field" value={value.hostLine}
        onChange={e=>set({...value,hostLine:e.target.value})} placeholder="I’m glad you’ll be part of this." data-testid="input-host-line" />
      <p className="caption mt-1.5">{160-value.hostLine.length} characters left.</p>
    </div>
  </fieldset>;
}

export function useLogoPreview(file: File | null | undefined){
  const [url,set]=useState<string>();
  useEffect(()=>{
    if(!file){set(undefined);return;}
    const href=URL.createObjectURL(file);
    set(href);
    return()=>URL.revokeObjectURL(href);
  },[file]);
  return url;
}

export function EventLogoField({visible,onChange,onError,disabled=false}:{visible:boolean;onChange:(file:File|null)=>void;onError:(text:string)=>void;disabled?:boolean}){
  const id=useId();
  return <div>
    <span className="label">{colivingDemo?'Community':'Event'} logo</span>
    <div className="flex flex-wrap items-center gap-3">
      <label htmlFor={id} className="btn btn-outline cursor-pointer focus-within:outline-2 focus-within:outline-accent" data-testid="button-upload-logo">
        <Upload size={16} />{visible?'Replace logo':'Upload logo'}
        <input id={id} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={disabled}
          onChange={e=>{
            const file=e.currentTarget.files?.[0];
            e.currentTarget.value='';
            if(!file)return;
            if(!validateLogo(file)){onError('Choose a PNG, JPG or WebP up to 2 MB.');return;}
            onError('');onChange(file);
          }} />
      </label>
      {visible&&<button type="button" disabled={disabled} className="tlink text-[13px]" onClick={()=>{onError('');onChange(null);}}>Remove logo</button>}
    </div>
    <p className="caption mt-2">PNG, JPG or WebP, up to 2 MB. Your logo appears on the invite and in {colivingDemo?'community':'event'} emails.</p>
  </div>;
}
export function EventDetailsPreview({value,event,accent,image,children}:{value:EditableEvent;event?:DreamEvent;accent?:string;image?:string;children?:ReactNode}){
  return <div className="lg:sticky lg:top-8">
    <p className="eyebrow mb-3">Live preview</p>
    <div className="rounded-[24px] bg-paper-2 p-4 sm:p-6">
      <InviteCard compact event={{...value,dateLabel:eventDateLabel(value.eventDate,value.dateOverride),
        logoText:event&&event.name===value.name?event.logoText:eventInitials(value.name),
        logoImage:image,accent:accent??event?.accent??'#5b3fe3'}}
        action={<span className="btn btn-accent pointer-events-none">Take my seat</span>} />
    </div>
    {children}
  </div>;
}
