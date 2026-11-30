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
export function conversationIntroduction(
  thread:Record<string,unknown>&{unlocked:boolean;reason:string},
  card?:Record<string,unknown>&{unlocked:boolean;direction:'help-you'|'help-other';explanation:string;email:string|null},
){
  const allowed=thread.unlocked&&card?.unlocked;
  const text=(value:unknown)=>typeof value==='string'?value:undefined;
  return {
    ...thread,
    direction:allowed?card.direction:undefined,
    email:allowed?card.email:null,
    // Use the same consent-gated, versioned entries as the resident's match.
    // Do not substitute somebody's current first Dream for the matched Dream.
    dream:allowed?text(card.direction==='help-you'?card.mine:card.theirs):undefined,
    give:allowed?text(card.direction==='help-you'?card.theirs:card.mine):undefined,
    reason:displayIntroductionReason(allowed?card.explanation||thread.reason:thread.reason),
  };
}
export async function liveConversation(actor:string,action:ConversationAction,payload:unknown){
  const args={p_actor:actor,p_action:action,p_payload:conversationPayload[action].parse(payload??{})};
  if(action!=='conversations')return rpc('live_conversation',args);
  const threads=await rpc<Array<Record<string,unknown>&{matchId:string;unlocked:boolean;reason:string}>>('live_conversation',args);
  if(!threads.some(thread=>thread.unlocked))return threads;
  // Reuse the attendee's consent-gated projection. Never use an unscoped lookup for contact.
  const cards=new Map((await attendeeIntroRows(actor)).map(row=>[row.id,row]));
  return threads.map(thread=>{
    const card=thread.unlocked?cards.get(thread.matchId):undefined;
    return conversationIntroduction(thread,card);
  });
}
