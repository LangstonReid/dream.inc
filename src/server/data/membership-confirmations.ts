import {checked,db} from './client.js';
import {eventEmailBrand} from './event-branding.js';
import type {EventEmailBrand} from '../notification-templates.js';
export interface ConfirmationRecipient {to:string;firstName:string;eventName:string;brand?:EventEmailBrand}
export async function confirmationRecipient(n:{person_id:string;scope_id:string}):Promise<ConfirmationRecipient|null>{
  const person=checked(await db().from('people').select('email,first_name,auth_user_id').eq('id',n.person_id).single());
  const scope=checked(await db().from('scopes').select('event_id').eq('id',n.scope_id).single());
  if(!person?.auth_user_id||!scope?.event_id)return null;
  const event=checked(await db().from('events').select('*').eq('id',scope.event_id).single());
  if(!event?.name)return null;
  return {to:person.email,firstName:person.first_name,eventName:event.name,brand:eventEmailBrand(event)};
}
