import {displayIntroductionReason} from './matching/reason-display.js';
export type TransactionalEmailType='introduction'|'introduced'|'reminder';
export interface IntroductionPerson {id:string;first_name:string;last_name?:string;email?:string}
export interface IntroductionContext {
  host:string;hostFirstName?:string;reply_to:string;to:string;reason:string;matchId:string;conversationId?:string;
  a:IntroductionPerson;b:IntroductionPerson;
  brand?:EventEmailBrand;
}
export interface EventEmailBrand {name:string;initials:string;image?:string}
export interface EmailContent {subject:string;text:string;html:string}
const escape=(text:string)=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function eventEmailMark(brand?:EventEmailBrand){
  if(!brand)return '';
  const label=escape(brand.name),mark=brand.image?.startsWith('https://')?
    `<img src="${escape(brand.image)}" width="48" height="48" alt="" style="vertical-align:middle;border-radius:12px;object-fit:contain">`:
    `<span style="display:inline-block;vertical-align:middle;padding:12px;background:#5b3fe3;color:white;border-radius:12px">${escape(brand.initials)}</span>`;
  return `<p style="margin:0 0 18px;font:600 15px Arial,sans-serif">${mark}&nbsp;&nbsp;${label}</p>`;
}
const first=(person:IntroductionPerson)=>{
  const value=person.first_name.trim().split(/\s+/)[0];
  if(!value)throw Error('Participant first name unavailable');
  return value;
};
export function privateIntroductionReason(reason:string,people:IntroductionPerson[]):string {
  for(const person of people){
    for(const value of [person.email,person.last_name].filter((value):value is string=>!!value)){
      reason=reason.replace(new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),'');
    }
  }
  return reason.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'')
    .replace(/(?:https?:\/\/|www\.)\S+/gi,'')
    .replace(/\+?\d[\d\s().-]{7,}\d/g,'').trim();
}

export function introductionEmail(kind:TransactionalEmailType,personId:string,context:IntroductionContext,matchesUrl:string):EmailContent {
  const {a,b,host}=context;
  if(personId!==a.id&&personId!==b.id)throw Error('Notification recipient is not a participant');
  const other=personId===a.id?b:a;
  const reason=displayIntroductionReason(kind==='introduced'?context.reason:privateIntroductionReason(context.reason,[a,b]));
  if(kind==='reminder'){
    const subject=`Still want to meet ${first(other)}?`;
    const text=`You have an introduction to ${first(other)} waiting for your answer.\n\n${reason}\n\nSay yes or pass on Dream:\n${matchesUrl}\n\n${host}`;
    return {subject,text,html:`${eventEmailMark(context.brand)}<div style="font-family: sans-serif; white-space: pre-wrap">${escape(text)}</div><p><a href="${escape(matchesUrl)}">View Matches</a></p>`};
  }
  const introduced=kind==='introduced';
  const id=introduced?context.conversationId:context.matchId;
  if(!id)throw Error('Introduction link unavailable');
  const href=new URL(`/${introduced?'messages':'matches'}/${encodeURIComponent(id)}`,matchesUrl).href;
  const hostFirst=(context.hostFirstName??host).trim().split(/\s+/)[0];
  const subject=introduced?`You're introduced: ${first(a)} and ${first(b)}`:`${host} thinks you two should talk`;
  const headline=introduced?`You're introduced to ${first(other)}.`:`${hostFirst} thinks you and ${first(other)} should talk.`;
  const action=introduced?'Open the conversation':'See the introduction';
  return brandedIntroduction(subject,headline,reason,action,href,context.brand);
}

function brandedIntroduction(subject:string,headline:string,reason:string,action:string,href:string,brand?:EventEmailBrand):EmailContent {
  const text=`Dream\n\n${headline}\n\n${reason}\n\n${action}: ${href}`;
  // Inline styles and a presentation table keep this usable in desktop and
  // mobile mail clients. There is one link in HTML, one in the text fallback.
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(subject)}</title></head>
<body style="margin:0;background:#f6f4ef;color:#1d1107;font-family:Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f6f4ef"><tr><td align="center" style="padding:24px 16px">
<div style="max-width:520px;margin:0 auto;padding:28px;text-align:left;background:#fbf9f6;border:1px solid #e6e1d7;border-radius:20px">
<p style="margin:0 0 24px;color:#5b3fe3;font-family:Georgia,serif;font-size:26px;letter-spacing:-0.03em">Dream</p>
 ${eventEmailMark(brand)}
<h1 style="margin:0 0 14px;font-family:Georgia,serif;font-weight:400;font-size:27px;line-height:1.25">${escape(headline)}</h1>
<p style="margin:0 0 24px;color:#3e3830;font-size:16px;line-height:1.6">${escape(reason)}</p>
<a href="${escape(href)}" style="display:inline-block;background:#5b3fe3;color:#fff;padding:13px 20px;border-radius:999px;font-size:15px;font-weight:bold;text-decoration:none">${escape(action)}</a>
</div></td></tr></table></body></html>`;
  return {subject,text,html};
}
