import { ReplitConnectors } from '@replit/connectors-sdk';
import {beginNotification,claimNotifications,discoverNotifications,finishNotification,introductionContext,notificationRecipient,type Notice} from './data/outbox.js';
import {introductionEmail,type IntroductionContext,type EmailContent} from './notification-templates.js';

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
}
export function notificationSettings(){
  // Preserve the existing sender configuration; operators need only one key.
  const from=(process.env.NOTIFICATION_FROM??process.env.DREAM_NOTIFICATION_FROM)?.trim()??'';
  // Sender identity must be a configured dream.inc address, not a display name
  // or an unverified fallback. Verification itself is a deployment prerequisite.
  if(!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@dream\.inc$/i.test(from))throw Error('Configure NOTIFICATION_FROM with the verified dream.inc sender');
  const base=process.env.DREAM_APP_URL;
  if(!base)throw Error('Configure DREAM_APP_URL for notification links');
  const url=new URL(base);
  if(url.protocol!=='https:'||url.username||url.password)throw Error('DREAM_APP_URL must be an HTTPS application origin');
  return {from,matchesUrl:new URL('/matches',url.origin).href};
}
const dependencies:NotificationDependencies={
  discover:discoverNotifications,claim:claimNotifications,begin:beginNotification,context:introductionContext,
  recipient:notificationRecipient,finish:finishNotification,transport:resendTransport,settings:notificationSettings,
  logFailure:()=>{process.stderr.write('[notifications] delivery processing failed; durable retry retained\n');},
};
// Extension boundary for D: inject a separate discover/handler for digest. Do
// not reuse a match's transactional dedupe key for organizer/event mail.
export async function dispatchNotifications(deps:NotificationDependencies=dependencies):Promise<void> {
  await deps.discover();
  const notices=await deps.claim();
  for(const n of notices){
    try{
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
      const providerId=await deps.transport(mail,`dream-notification-${n.id}`);
      await deps.finish(n,'submitted',null,providerId);
    }catch{
      deps.logFailure();
      try{await deps.finish(n,'failed','Email submission could not be confirmed');}
      catch{deps.logFailure();} // One broken status write never stops other mail.
    }
  }
}
