import {displayReason} from './matching/reason-display.js';
export type TransactionalEmailType='introduction'|'introduced'|'reminder';
export interface IntroductionPerson {id:string;first_name:string;last_name?:string;email?:string}
export interface IntroductionContext {
  host:string;reply_to:string;to:string;reason:string;
  a:IntroductionPerson;b:IntroductionPerson;
  dream?:{person_id:string;text:string};give?:{person_id:string;text:string};
}
export interface EmailContent {subject:string;text:string;html:string}
const escape=(text:string)=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const first=(person:IntroductionPerson)=>{
  const value=person.first_name.trim().split(/\s+/)[0];
  if(!value)throw Error('Participant first name unavailable');
  return value;
};
const full=(person:IntroductionPerson)=>[person.first_name,person.last_name].filter(Boolean).join(' ');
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
  let subject:string,text:string;
  if(kind==='introduced'){
    if(!a.email||!b.email||!context.dream||!context.give)throw Error('Introduction details unavailable');
    const dreamer=context.dream.person_id===a.id?a:b;
    const giver=context.give.person_id===a.id?a:b;
    subject=`You're introduced: ${first(a)} and ${first(b)}`;
    text=`${full(a)}: ${a.email}\n${full(b)}: ${b.email}\n\n${displayReason(context.reason)}\n\n${full(dreamer)}'s Dream:\n${context.dream.text}\n\n${full(giver)}'s Give:\n${context.give.text}\n\n${first(dreamer)}, as the dreamer, why not write first?`;
  }else{
    // Only first names and the reason enter pre-consent templates. Context is
    // projected server-side, with contact strings removed from the reason.
    subject=kind==='introduction'?`${host} thinks you two should talk`:`Still want to meet ${first(other)}?`;
    const reason=displayReason(privateIntroductionReason(context.reason,[a,b]));
    text=kind==='introduction'
      ?`I think you and ${first(other)} should talk.\n\n${reason}\n\nReview your introduction on Dream:\n${matchesUrl}\n\n${host}`
      :`You have an introduction to ${first(other)} waiting for your answer.\n\n${reason}\n\nSay yes or pass on Dream:\n${matchesUrl}\n\n${host}`;
  }
  const button=kind==='introduced'?'':`<p><a href="${escape(matchesUrl)}">View Matches</a></p>`;
  return {subject,text,html:`<div style="font-family: sans-serif; white-space: pre-wrap">${escape(text)}</div>${button}`};
}
