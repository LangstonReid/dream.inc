import {z} from 'zod';
import {rpc} from './client.js';
const id=z.string().uuid();
export const conversationPayload={
  conversations:z.object({}).strict(),
  messages:z.object({conversationId:id,cursor:id.optional()}).strict(),
  send:z.object({conversationId:id,clientId:id,text:z.string().trim().min(1).max(2000)}).strict(),
  'mark-read':z.object({conversationId:id,messageId:id.optional()}).strict(),
};
export type ConversationAction=keyof typeof conversationPayload;
export async function liveConversation(actor:string,action:ConversationAction,payload:unknown){
  return rpc('live_conversation',{p_actor:actor,p_action:action,p_payload:conversationPayload[action].parse(payload??{})});
}
