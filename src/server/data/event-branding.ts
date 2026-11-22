import {checked,db,rpc} from './client.js';
import {databaseConfig} from '../config.js';

export const EVENT_LOGO_BUCKET='event-logos';
export const validLogoPath=(path:unknown):path is string=>typeof path==='string'&&
  /^(?:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\/){2}[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.png$/.test(path);

export interface EventBrandingTarget {eventId:string;organizationId:string;logoPath:string|null}
export const eventBrandingTarget=(actor:string,key:string)=>rpc<EventBrandingTarget|null>('event_branding_target',{p_actor:actor,p_key:key});
export const saveEventBranding=(actor:string,key:string,details:Record<string,unknown>|null,change:boolean,logo:string|null,expected:string|null)=>
  rpc<{event:Record<string,unknown>;oldLogoPath:string|null}|null>('save_event_branding',
    {p_actor:actor,p_key:key,p_details:details,p_change_logo:change,p_logo:logo,p_expected:expected});
export async function putEventLogo(path:string,bytes:Buffer){
  checked(await db().storage.from(EVENT_LOGO_BUCKET).upload(path,bytes,{contentType:'image/png',cacheControl:'86400',upsert:false}));
}
export async function removeEventLogo(path:string){
  if(validLogoPath(path))checked(await db().storage.from(EVENT_LOGO_BUCKET).remove([path]));
}
export function eventLogoUrl(path:unknown):string|undefined{
  if(!validLogoPath(path))return undefined;
  return new URL(`/storage/v1/object/public/${EVENT_LOGO_BUCKET}/${path}`,databaseConfig().url).href;
}
export function eventEmailBrand(event:{name:string;logo_object_path?:string|null;presentation?:{logoText?:string}}){
  const initials=(event.presentation?.logoText||event.name.split(/\s+/).slice(0,2).map(w=>w[0]).join('')||'D').slice(0,3).toUpperCase();
  return {name:event.name,initials,image:eventLogoUrl(event.logo_object_path)};
}
export const readEventMark=(key:string)=>rpc<{eventLogoPath?:string;logoText?:string;name?:string;archivedAt?:string}|null>('dream_invite',{invite_key:key});
