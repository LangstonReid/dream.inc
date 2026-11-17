import {createHmac,timingSafeEqual} from 'node:crypto';
import {rpc} from './data/client.js';

export interface WebhookRequest {
  method?:string;headers:Record<string,string|string[]|undefined>;
  body?:unknown;[Symbol.asyncIterator]?:()=>AsyncIterator<Uint8Array>;
}
export interface WebhookResponse {
  status:(code:number)=>WebhookResponse;json:(body:unknown)=>unknown;
  setHeader:(name:string,value:string)=>unknown;
}
export function verifyNotificationWebhook(raw:string,headers:WebhookRequest['headers'],secret:string,now=Date.now()):string{
  const id=headers['svix-id'],timestamp=headers['svix-timestamp'],signature=headers['svix-signature'];
  if(typeof id!=='string'||typeof timestamp!=='string'||typeof signature!=='string'||
    !/^\d+$/.test(timestamp)||Math.abs(now/1000-Number(timestamp))>300)throw Error('Invalid webhook signature');
  const key=Buffer.from(secret.replace(/^whsec_/,''),'base64');
  if(key.length<16)throw Error('Invalid webhook configuration');
  const expected=createHmac('sha256',key).update(`${id}.${timestamp}.${raw}`).digest();
  const valid=signature.split(/\s+/).some(part=>{
    const [version,value]=part.split(',');
    if(version!=='v1'||!value)return false;
    const actual=Buffer.from(value,'base64');
    return actual.length===expected.length&&timingSafeEqual(actual,expected);
  });
  if(!valid)throw Error('Invalid webhook signature');
  return id;
}
export interface NotificationEvent {eventId:string;providerId:string;type:'email.delivered'|'email.bounced';at:string}
export async function recordNotificationEvent(event:NotificationEvent){
  await rpc('record_notification_event',{p_event_id:event.eventId,p_provider_id:event.providerId,p_type:event.type,p_at:event.at});
}
export async function handleNotificationWebhook(req:WebhookRequest,res:WebhookResponse,
  options:{secret?:string;record?:(event:NotificationEvent)=>Promise<void>}={}){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  const secret=options.secret??process.env.RESEND_WEBHOOK_SECRET;
  if(!secret)return res.status(503).json({error:'Webhook verification is not configured'});
  let raw:string,eventId:string;
  try{
    if(typeof req.body==='string')raw=req.body;
    else if(Buffer.isBuffer(req.body))raw=req.body.toString('utf8');
    else if(req.body!==undefined)throw Error('Raw request body required');
    else{
      const chunks:Buffer[]=[];let bytes=0;
      if(!req[Symbol.asyncIterator])throw Error('Raw request body required');
      for await(const chunk of req as AsyncIterable<Uint8Array>){
        bytes+=chunk.length;if(bytes>262144)throw Error('Webhook too large');
        chunks.push(Buffer.from(chunk));
      }
      raw=Buffer.concat(chunks).toString('utf8');
    }
    eventId=verifyNotificationWebhook(raw,req.headers,secret);
  }catch{return res.status(400).json({error:'Invalid webhook signature or body'});}
  let event:NotificationEvent;
  try{
    const payload=JSON.parse(raw);
    if(payload.type!=='email.delivered'&&payload.type!=='email.bounced')return res.status(200).json({received:true});
    if(typeof payload.data?.email_id!=='string'||!payload.data.email_id||
      typeof payload.created_at!=='string'||!Number.isFinite(Date.parse(payload.created_at)))throw Error('Invalid event');
    event={eventId,providerId:payload.data.email_id,type:payload.type,at:payload.created_at};
  }catch{return res.status(400).json({error:'Invalid webhook event'});}
  try{
    await (options.record??recordNotificationEvent)(event);
    return res.status(200).json({received:true});
  }catch{return res.status(503).json({error:'Could not save webhook event'});}
}
