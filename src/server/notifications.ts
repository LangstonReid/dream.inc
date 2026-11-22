import { ReplitConnectors } from '@replit/connectors-sdk';
import {beginNotification,claimNotifications,discoverNotifications,finishNotification,introductionContext,notificationRecipient,type Notice} from './data/outbox.js';
import {introductionEmail,type IntroductionContext,type EmailContent} from './notification-templates.js';
import {notificationSettings} from './notification-settings.js';
import {prepareMessageNudge} from './message-nudges.js';
import {withAttendeeEmailLink} from './email-sign-in.js';
export {notificationSettings} from './notification-settings.js';

// Retained for optional conversation alerts. Introduction mail uses the three
// transactional templates, never the conversation body.
export function notificationText(kind:Notice['kind']) {
  return kind==='message' ? 'You have a new message in Dream. Sign in to read it. You can change email preferences in Messages.'
    : 'You have a new introduction in Dream. Sign in to review it. Conversation opens only when both members accept. You can change email preferences in Messages.';
}
export interface NotificationMail extends EmailContent {from:string;to:string[];reply_to?:string}
export type NotificationTransport=(mail:NotificationMail,idempotencyKey:string)=>Promise<string>;
// Existing verified Resend connector transport. No direct provider key is added.
export const resendTransport:NotificationTransport=async(mail,idempotencyKey)=>{
  const response=await new ReplitConnectors().proxy('resend','/emails',{
    method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':idempotencyKey},
    body:JSON.stringify(mail),signal:AbortSignal.timeout(10000),
  });
  if(!response.ok)throw Error('Email provider rejected submission');
  const result=await response.json() as {id?:string};
  if(!result.id)throw Error('Email provider did not confirm submission');
  return result.id;
};
export interface NotificationDependencies {
  discover:()=>Promise<unknown>;claim:()=>Promise<Notice[]>;
  begin:(notice:Notice)=>Promise<boolean>;
  context:(notice:Notice)=>Promise<IntroductionContext|null>;
  recipient:(notice:Notice)=>Promise<string|null>;
  finish:typeof finishNotification;
  transport:NotificationTransport;
  settings:()=>{from:string;matchesUrl:string};
  logFailure:()=>void;
  message?:(notice:Notice,settings:{from:string;matchesUrl:string})=>Promise<NotificationMail|null>;
  emailLink?:typeof withAttendeeEmailLink;
}
const dependencies:NotificationDependencies={
  discover:discoverNotifications,claim:claimNotifications,begin:beginNotification,context:introductionContext,
  recipient:notificationRecipient,finish:finishNotification,transport:resendTransport,settings:notificationSettings,
  message:prepareMessageNudge,emailLink:withAttendeeEmailLink,
  logFailure:()=>{process.stderr.write('[notifications] delivery processing failed; durable retry retained\n');},
};
// Extension boundary for D: inject a separate discover/handler for digest. Do
// not reuse a match's transactional dedupe key for organizer/event mail.
export async function dispatchNotifications(deps:NotificationDependencies=dependencies):Promise<void> {
  await deps.discover();
  const notices=await deps.claim();
  for(const n of notices){
    try{
      if(n.kind==='message'&&deps.message){
        const mail=await deps.message(n,deps.settings());
        if(!mail||!await deps.begin(n))continue;
        const providerId=await deps.transport(mail,`dream-notification-${n.id}`);
        await deps.finish(n,'submitted',null,providerId);
        continue;
      }
      if(!await deps.begin(n))continue;
      let to:string|null,context:IntroductionContext|null=null;
      if(n.kind==='message')to=await deps.recipient(n);
      else{context=await deps.context(n);to=context?.to??null;}
      if(!to){await deps.finish(n,'cancelled','Introduction no longer eligible');continue;}
      const settings=deps.settings();
      let content:EmailContent;
      if(n.kind==='message')content={subject:'New Dream message',text:notificationText('message'),html:''};
      else content=introductionEmail(n.kind,n.person_id,context!,settings.matchesUrl);
      const host=context?.host.replace(/[\r\n"<>]/g,' ').trim();
      const mail:NotificationMail={...content,from:host?`"${host}" <${settings.from}>`:settings.from,to:[to],
        ...(context?{reply_to:context.reply_to}:{})};
      // Stable key across crashes, leases and retries. Accepted is not delivered.
      const target=n.kind==='introduced'&&context?.conversationId?`/messages/${context.conversationId}`
        : n.kind==='introduction'&&context?`/matches/${context.matchId}`:null;
      const outgoing=target&&deps.emailLink?await deps.emailLink(mail,{source:`notice:${n.id}`,personId:n.person_id,
        destination:target,origin:settings.matchesUrl}):mail;
      const providerId=await deps.transport(outgoing,`dream-notification-${n.id}`);
      await deps.finish(n,'submitted',null,providerId);
    }catch{
      deps.logFailure();
      try{await deps.finish(n,'failed','Email submission could not be confirmed');}
      catch{deps.logFailure();} // One broken status write never stops other mail.
    }
  }
}
