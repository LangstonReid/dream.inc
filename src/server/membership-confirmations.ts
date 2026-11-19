import {checked,db,rpc} from './data/client.js';
import {notificationSettings} from './notification-settings.js';
import {resendTransport,type NotificationMail,type NotificationTransport} from './notifications.js';

interface Confirmation {id:string;scope_id:string;person_id:string;locked_at:string;mail:NotificationMail|null}
interface Recipient {to:string;firstName:string;eventName:string}
const escape=(text:string)=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function membershipConfirmationMail(person:Recipient,settings:ReturnType<typeof notificationSettings>):NotificationMail {
  const name=person.firstName.trim().split(/\s+/)[0]||'there';
  const event=person.eventName.replace(/[\r\n]+/g,' ').trim();
  const profile=new URL('/profile',settings.matchesUrl).href;
  const text=`Hi ${name},\n\nYour profile is saved, and you’ve joined ${event}.\n\nYou can return to your profile here:\n${profile}\n\nWe’ll email you when your host has an introduction for you.\n\nDream`;
  return {from:`Dream <${settings.from}>`,to:[person.to],subject:`You’re in: ${event}`,text,
    html:`<div style="font-family: sans-serif; white-space: pre-wrap">${escape(text)}</div><p><a href="${escape(profile)}">View your profile</a></p>`};
}
async function recipient(n:Confirmation):Promise<Recipient|null> {
  const person=checked(await db().from('people').select('email,first_name,auth_user_id').eq('id',n.person_id).single());
  const scope=checked(await db().from('scopes').select('event_id').eq('id',n.scope_id).single());
  if(!person?.auth_user_id||!scope?.event_id)return null;
  const event=checked(await db().from('events').select('name').eq('id',scope.event_id).single());
  if(!event?.name)return null;
  return {to:person.email,firstName:person.first_name,eventName:event.name};
}
interface Dependencies {
  claim:(id?:string)=>Promise<Confirmation[]>;recipient:typeof recipient;
  begin:(n:Confirmation,mail:NotificationMail)=>Promise<NotificationMail|null>;
  finish:(n:Confirmation,status:'submitted'|'failed'|'cancelled',providerId?:string)=>Promise<void>;
  transport:NotificationTransport;settings:typeof notificationSettings;logFailure:()=>void;
}
const dependencies:Dependencies={
  claim:id=>rpc('claim_membership_confirmations',{p_id:id??null}),recipient,
  begin:(n,mail)=>rpc('begin_membership_confirmation',{p_id:n.id,p_locked_at:n.locked_at,p_mail:mail}),
  finish:(n,status,providerId)=>rpc('finish_membership_confirmation',{
    p_id:n.id,p_locked_at:n.locked_at,p_status:status,p_provider_id:providerId??null}),
  transport:resendTransport,settings:notificationSettings,
  logFailure:()=>process.stderr.write('[membership confirmation] submission unconfirmed; durable retry retained\n'),
};
export async function dispatchMembershipConfirmations(id?:string,deps:Dependencies=dependencies) {
  for(const n of await deps.claim(id)){
    try{
      const person=await deps.recipient(n);
      if(!person){await deps.finish(n,'cancelled');continue;}
      const mail=await deps.begin(n,n.mail??membershipConfirmationMail(person,deps.settings()));
      if(!mail)continue;
      const providerId=await deps.transport(mail,`dream-membership-confirmation-${n.id}`);
      await deps.finish(n,'submitted',providerId);
    }catch{
      deps.logFailure();
      try{await deps.finish(n,'failed');}catch{deps.logFailure();}
    }
  }
}
