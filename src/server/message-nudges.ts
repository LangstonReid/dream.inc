import {rpc} from './data/client.js';
import {emailConversationForMatch} from './data/email-sign-in.js';
import type {Notice} from './data/outbox.js';
import type {NotificationMail} from './notifications.js';
import {emailSignInEnabled,withAttendeeEmailLink} from './email-sign-in.js';
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export interface NudgeContext {to:string;sender:string;host:string;replyTo:string;conversationId:string;preview:string;count:number}
export function messageNudgeMail(c:NudgeContext,settings:{from:string;matchesUrl:string}):NotificationMail{
  const sender=c.sender.trim().split(/\s+/)[0]||'Someone';
  const host=c.host.replace(/[\r\n"<>]/g,' ').trim()||'Your host';
  const url=new URL(`/messages/${c.conversationId}`,settings.matchesUrl).href;
  const text=`${sender} wrote to you on Dream.\n\n${c.preview.slice(0,140)}${c.count>1?`\n\n${c.count} unread messages.`:''}\n\nRead and reply:\n${url}\n\nYou can change email notifications in Messages.\n\n${host}`.replace(/—/g,',');
  return {from:`"${host}" <${settings.from}>`,reply_to:c.replyTo,to:[c.to],subject:`${sender} wrote to you on Dream`.replace(/—/g,','),
    text,html:`<div style="font-family:sans-serif;white-space:pre-wrap">${escape(text)}</div><p><a href="${escape(url)}">Read and reply</a></p>`};
}
export async function prepareMessageNudge(n:Notice,settings:{from:string;matchesUrl:string}):Promise<NotificationMail|null>{
  const result=await rpc<{mail?:NotificationMail;context?:NudgeContext}|null>('prepare_message_nudge',{p_id:n.id,p_locked_at:n.locked_at});
  if(!result)return null;
  const mail=result.mail??(result.context?messageNudgeMail(result.context,settings):null);
  if(!mail)return null;
  const saved=await rpc<NotificationMail|null>('save_message_nudge_mail',{p_id:n.id,p_locked_at:n.locked_at,p_mail:mail});
  if(!saved||!emailSignInEnabled())return saved;
  const conversationId=result.context?.conversationId??await emailConversationForMatch(n.match_id);
  return conversationId?withAttendeeEmailLink(saved,{source:`notice:${n.id}`,personId:n.person_id,
    destination:`/messages/${conversationId}`,origin:settings.matchesUrl}):saved;
}
