import {rpc} from './data/client.js';
import {confirmationRecipient,type ConfirmationRecipient} from './data/membership-confirmations.js';
import {notificationSettings} from './notification-settings.js';
import {resendTransport,type NotificationMail,type NotificationTransport} from './notifications.js';
import {withAttendeeEmailLink} from './email-sign-in.js';
import {eventEmailMark} from './notification-templates.js';

interface Confirmation {id:string;scope_id:string;person_id:string;locked_at:string;mail:NotificationMail|null}
type Recipient=ConfirmationRecipient;
const escape=(text:string)=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function membershipConfirmationMail(person:Recipient,settings:ReturnType<typeof notificationSettings>):NotificationMail {
  const name=person.firstName.trim().split(/\s+/)[0]||'there';
  const event=person.eventName.replace(/[\r\n]+/g,' ').trim();
  const profile=new URL('/profile',settings.matchesUrl).href;
  const text=`Hi ${name},\n\nYour profile is saved, and you’ve joined ${event}.\n\nYou can return to your profile here:\n${profile}\n\nWe’ll email you when your host has an introduction for you.\n\nDream`;
  return {from:`Dream <${settings.from}>`,to:[person.to],subject:`You’re in: ${event}`,text,
    html:`${eventEmailMark(person.brand)}<div style="font-family: sans-serif; white-space: pre-wrap">${escape(text)}</div><p><a href="${escape(profile)}">View your profile</a></p>`};
}
const recipient=confirmationRecipient;
interface Dependencies {
  claim:(id?:string)=>Promise<Confirmation[]>;recipient:typeof recipient;
  begin:(n:Confirmation,mail:NotificationMail)=>Promise<NotificationMail|null>;
  finish:(n:Confirmation,status:'submitted'|'failed'|'cancelled',providerId?:string)=>Promise<void>;
  transport:NotificationTransport;settings:typeof notificationSettings;logFailure:()=>void;
  emailLink?:typeof withAttendeeEmailLink;
}
const dependencies:Dependencies={
  claim:id=>rpc('claim_membership_confirmations',{p_id:id??null}),recipient,
  begin:(n,mail)=>rpc('begin_membership_confirmation',{p_id:n.id,p_locked_at:n.locked_at,p_mail:mail}),
  finish:(n,status,providerId)=>rpc('finish_membership_confirmation',{
    p_id:n.id,p_locked_at:n.locked_at,p_status:status,p_provider_id:providerId??null}),
  transport:resendTransport,settings:notificationSettings,emailLink:withAttendeeEmailLink,
  logFailure:()=>process.stderr.write('[membership confirmation] submission unconfirmed; durable retry retained\n'),
};
export async function dispatchMembershipConfirmations(id?:string,deps:Dependencies=dependencies) {
  for(const n of await deps.claim(id)){
    try{
      const person=await deps.recipient(n);
      if(!person){await deps.finish(n,'cancelled');continue;}
      const settings=deps.settings();
      const mail=await deps.begin(n,n.mail??membershipConfirmationMail(person,settings));
      if(!mail)continue;
      const outgoing=deps.emailLink?await deps.emailLink(mail,{source:`membership:${n.id}`,personId:n.person_id,
        scopeId:n.scope_id,destination:'/profile',origin:settings.matchesUrl}):mail;
      const providerId=await deps.transport(outgoing,`dream-membership-confirmation-${n.id}`);
      await deps.finish(n,'submitted',providerId);
    }catch{
      deps.logFailure();
      try{await deps.finish(n,'failed');}catch{deps.logFailure();}
    }
  }
}
