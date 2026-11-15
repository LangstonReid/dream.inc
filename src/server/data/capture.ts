import {z} from 'zod';
import {checked,db,rpc} from './client.js';
import {prepareEntry} from './entries.js';
import type {Slots} from '../labeling/types.js';
export const itemSchema=z.object({id:z.string(),text:z.string().trim().min(3).max(2000),category:z.string().optional()}).passthrough();
const profileSchema=z.object({
  northStar:z.string().max(4000).optional(),dreams:z.array(itemSchema).min(3).max(5),gives:z.array(itemSchema).min(3).max(100),
  givesStatus:z.string().optional(),givesBannerSeen:z.boolean().optional(),linkedin:z.string().max(2000).optional(),
  links:z.unknown().optional(),visibility:z.unknown().optional(),updatedAt:z.string().optional()
}).strip();
export const membershipSchema=z.object({eventId:z.string().max(100),mode:z.enum(['coaching','typed']),profile:profileSchema}).strip();
export async function loadCaptureSnapshot(actor:string) {return rpc<any>('capture_snapshot',{p_actor:actor});}
export async function saveProfile(actor:string,profile:unknown) {
  const p=z.object({firstName:z.string().trim().min(1).max(100),lastName:z.string().trim().min(1).max(100),
    notify:z.object({newMatch:z.boolean(),newMessage:z.boolean()}),activeEventId:z.string().max(100)}).strict().parse(profile);
  return rpc('capture_settings',{p_actor:actor,p_profile:p});
}
export async function savePreferences(actor:string,preferences:unknown){
  const p=z.object({organizationBrandDefaults:z.unknown(),eventBrandingEnabled:z.unknown(),eventBrandOverrides:z.unknown(),
    brandHistory:z.unknown(),brandFeatureInterests:z.array(z.string())}).strict().parse(preferences);
  assertSize(p,150000);
  return rpc('capture_settings',{p_actor:actor,p_preferences:p});
}
export async function saveEvent(actor:string,event:unknown) {
  const e=z.object({id:z.string().min(1).max(100),name:z.string().trim().min(1).max(200),token:z.string().regex(/^[a-z0-9][a-z0-9-]{2,79}$/),active:z.boolean()}).passthrough().parse(event);
  assertSize(e,150000);
  return rpc<string>('capture_save_event',{p_actor:actor,p_event:e});
}
export async function saveMembership(actor:string,input:unknown) {
  const m=membershipSchema.parse(input);assertSize(m,60000);
  const {dreams,gives,...settings}=m.profile;
  const event=checked(await db().from('events').select('id,active').eq('legacy_id',m.eventId).single());
  if(!event)throw new Error('Event not found');
  const scopeRow=checked(await db().from('scopes').select('id').eq('event_id',event.id).single());
  if(!scopeRow)throw new Error('Scope not found');
  const scope=scopeRow.id as string;
  const prepared:Record<string,unknown>[]=[];
  const overflow:Record<string,unknown>[]=[];
  // Snapshot conversion preserves all approved text. Three matching slots
  // are indexed; extra approved items remain visible but do not incur costs.
  for(const [side,items] of [['dream',dreams],['give',gives]] as const){
    for(let i=0;i<Math.min(items.length,3);i++){
      const item=items[i];
      const slots:Slots={what:{value:item.text,source:'typed'}};
      prepared.push({...await prepareEntry(scope,side,i+1,slots,'legacy',item.text,item.text,item.category),ui:item});
    }
    overflow.push(...items.slice(3).map((item,i)=>({side,position:i+4,item})));
  }
  return rpc('capture_commit_membership',{p_actor:actor,p_event:m.eventId,p_metadata:{mode:m.mode,profile:settings},p_prepared:prepared,p_overflow:overflow});
}
export async function invite(key:string) {
  z.string().min(1).max(100).parse(key);
  return rpc('dream_invite',{invite_key:key});
}
function assertSize(value:unknown,max:number){
  const json=JSON.stringify(value);
  if(Buffer.byteLength(json)>max)throw new Error('Saved information is too large');
  if(json.includes('data:'))throw new Error('Embedded files are not supported');
}
