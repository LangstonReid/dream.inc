import { z } from 'zod';
import { rpc } from './client.js';
import {notificationSenderConfigured} from '../notification-settings.js';
import {displayIntroductionReason} from '../matching/reason-display.js';

const matchId = z.string().uuid();
export const communicationInput = z.discriminatedUnion('operation', [
  z.object({operation:z.literal('inbox')}).strict(),
  z.object({operation:z.literal('reports')}).strict(),
  z.object({operation:z.literal('retry_notification'),notificationId:z.string().uuid()}).strict(),
  z.object({operation:z.literal('preferences'),introductions:z.boolean(),messages:z.boolean()}).strict(),
  z.object({operation:z.literal('send'),matchId,clientId:z.string().uuid(),text:z.string().trim().min(1).max(2000)}).strict(),
  z.object({operation:z.literal('block'),matchId}).strict(),
  z.object({operation:z.literal('report'),matchId,reason:z.string().trim().min(3).max(2000)}).strict(),
  z.object({operation:z.literal('moderate'),matchId,reportId:z.string().uuid()}).strict(),
]);
export async function communicate(actor:string,input:unknown) {
  const {operation,...payload}=communicationInput.parse(input);
  const data=await rpc<Record<string,unknown>>('communicate',{p_actor:actor,p_action:operation,p_payload:payload});
  // Do not truncate human moderation reports or conversation messages.
  return operation==='inbox'?{...data,threads:(data.threads as Array<Record<string,unknown>&{reason:string}>??[])
    .map(thread=>({...thread,reason:displayIntroductionReason(thread.reason)})),
    emailConfigured:notificationSenderConfigured(),smsAvailable:false}:data;
}
