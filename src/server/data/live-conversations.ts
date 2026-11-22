import {z} from 'zod';
import {rpc} from './client.js';
import {attendeeIntroRows} from './live.js';
import {displayIntroductionReason} from '../matching/reason-display.js';
const id=z.string().uuid();
export const conversationPayload={
  conversations:z.object({}).strict(),
  messages:z.object({conversationId:id,cursor:id.optional()}).strict(),
  send:z.object({conversationId:id,clientId:id,text:z.string().trim().min(1).max(2000)}).strict(),
  'mark-read':z.object({conversationId:id,messageId:id.optional()}).strict(),
};
export type ConversationAction=keyof typeof conversationPayload;
export async function liveConversation(actor:string,action:ConversationAction,payload:unknown){
  const args={p_actor:actor,p_action:action,p_payload:conversationPayload[action].parse(payload??{})};
  if(action!=='conversations')return rpc('live_conversation',args);
  const threads=await rpc<Array<Record<string,unknown>&{matchId:string;unlocked:boolean;reason:string}>>('live_conversation',args);
  if(!threads.some(thread=>thread.unlocked))return threads;
  // Reuse the attendee's consent-gated projection. Never use an unscoped lookup for contact.
  const cards=new Map((await attendeeIntroRows(actor)).map(row=>[row.id,row]));
  return threads.map(thread=>{
    const card=thread.unlocked?cards.get(thread.matchId):undefined;
    return {...thread,direction:card?.direction,email:card?.unlocked?card.email:null,
      reason:displayIntroductionReason(card?.explanation||thread.reason)};
  });
}
