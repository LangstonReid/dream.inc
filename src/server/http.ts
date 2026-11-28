import {timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {providerMode,relationalEnabled} from './config.js';
import {authenticate,ensurePerson} from './data/client.js';
import {loadCaptureSnapshot,saveProfile,savePreferences,saveEvent,saveMembership,invite,respondToIntro} from './data/capture.js';
import {getOrganizerMatches,getRoomPreview,acceptPair,skipPair,markSeen,matchForIntro,saveIntro,claimIntro,releaseIntro} from './data/matching.js';
import {adminMetrics,enqueueIntroRetry} from './data/jobs.js';
import {providerForScope} from './ai/index.js';
import {legacyRequest} from './data/legacy.js';
import {attendeeMatches,organizerMatches,publicRoomPreview,resolveScope,respondToMatch} from './data/live.js';
import {saveEntry} from './data/entries.js';
import {slotSchema} from './labeling/types.js';
import {communicate} from './data/communications.js';
import {dispatchNotifications} from './notifications.js';
import {captureFailureDiagnostic} from './capture-errors.js';
import {liveConversation} from './data/live-conversations.js';
import {manageCommunityMembers} from './data/community-members.js';
export interface APIRequest {method?:string;headers:Record<string,string|string[]|undefined>;body?:unknown;
  log?:{error:(fields:Record<string,unknown>,message:string)=>void}}
export interface APIResponse {status:(n:number)=>APIResponse;json:(v:unknown)=>unknown;setHeader:(n:string,v:string)=>unknown}
const request=z.object({action:z.enum(['load','profile','preferences','event','membership','invite','preview','matches','accept','skip','seen','admin','entry','respond','accept-intro','decline-intro','communications','conversations','messages','send','mark-read','organizer-members']),payload:z.unknown().optional()}).strict();
export async function handleCapture(req:APIRequest,res:APIResponse){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  try{
    providerMode();const body=request.parse(req.body);
    const header=req.headers.authorization;
    const token=typeof header==='string'?header.replace(/^Bearer /i,''):'';
    if(!relationalEnabled()){
      return res.status(200).json({data:(await legacyRequest(body.action,body.payload,token))??null});
    }
    if(body.action==='invite')return res.status(200).json({data:await invite(z.string().parse(body.payload))});
    if(body.action==='preview'&&typeof body.payload==='object'&&body.payload!==null&&'eventId' in body.payload){
      const p=z.object({eventId:z.string().min(1).max(200)}).strict().parse(body.payload);
      return res.status(200).json({data:await publicRoomPreview(p.eventId)});
    }
    if(body.action==='admin'){
      const expected=process.env.SUPABASE_SERVICE_ROLE_KEY??'';
      if(!expected||Buffer.byteLength(token)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(token),Buffer.from(expected)))return res.status(403).json({error:'Access denied'});
      return res.status(200).json({data:await adminMetrics()});
    }
    const user=await authenticate(token);
    if(!user.email_confirmed_at)throw new Error('Sign in required');
    const actor=await ensurePerson(user);
    let data:unknown=null;
    switch(body.action){
      case 'organizer-members':data=await manageCommunityMembers(actor,body.payload);break;
      case 'conversations':case 'messages':case 'send':case 'mark-read':data=await liveConversation(actor,body.action,body.payload);break;
      case 'communications':data=await communicate(actor,body.payload);break;
      case 'load':data=await loadCaptureSnapshot(actor);break;
      case 'profile':data=await saveProfile(actor,body.payload);break;
      case 'preferences':data=await savePreferences(actor,body.payload);break;
      case 'event':data=await saveEvent(actor,body.payload);break;
      case 'membership':data=await saveMembership(actor,body.payload);break;
      case 'preview':data=await getRoomPreview(actor,z.string().uuid().parse(body.payload));break;
      case 'matches':{
        if(body.payload===undefined){data=await attendeeMatches(actor);break;}
        const p=z.object({eventId:z.string().min(1).max(200),band:z.number().int().min(0).max(108)}).parse(body.payload);
        data=await organizerMatches(actor,p.eventId,p.band);break;
      }
      case 'entry':{
        const p=z.object({eventId:z.string().min(1).max(200),side:z.enum(['dream','give']),position:z.number().int().min(1).max(3),
          text:z.string().min(3).max(2000),slots:slotSchema.optional(),category:z.string().optional()}).strict().parse(body.payload);
        const scope=await resolveScope(p.eventId);
        data=await saveEntry(actor,scope.id,p.side,p.position,p.slots??{what:{value:p.text,source:'typed'}},'legacy',p.text,p.text,p.category);
        break;
      }
      case 'respond':{
        const p=z.object({id:z.string().uuid(),accept:z.boolean()}).strict().parse(body.payload);
        data=await respondToMatch(actor,p.id,p.accept);break;
      }
      case 'accept-intro':case 'decline-intro':{
        data=await respondToIntro(actor,body.payload,body.action==='accept-intro');break;
      }
      case 'accept':case 'skip':case 'seen':{
        const p=z.object({scope:z.string().uuid(),a:z.string().uuid(),b:z.string().uuid()}).parse(body.payload);
        if(body.action==='skip')data=await skipPair(actor,p.scope,p.a,p.b);
        else if(body.action==='seen')data=await markSeen(actor,p.scope,p.a,p.b);
        else{
          data=await acceptPair(actor,p.scope,p.a,p.b);
          const m=await matchForIntro(String(data));
          if(!m.match.intro_text&&await claimIntro(p.scope,String(data)))try{await saveIntro(String(data),await providerForScope(p.scope).writeIntro(m.input));}
          catch{await releaseIntro(String(data));await enqueueIntroRetry(p.scope);}
        }
        break;
      }
    }
    // Delivery failure must not turn a committed message into a failed send.
    // Durable outbox status is displayed separately from saved conversation data.
    if(body.action==='communications')await dispatchNotifications().catch(()=>undefined);
    // A committed void RPC must still have a data key after JSON serialization.
    return res.status(200).json({data:data??null});
  }catch(error){
    const parsed=request.safeParse(req.body);
    req.log?.error({event:'capture_failure',action:parsed.success?parsed.data.action:'invalid',
      ...captureFailureDiagnostic(error)},'Capture request failed');
    const message=error instanceof Error?error.message:'Request failed';
    if(parsed.success&&parsed.data.action==='organizer-members'){
      const safe=new Set(['Community not found','Member not found','Community team members cannot be removed here',
        'This community is not accepting new members','This person has already joined','Only pending invitations can be resent',
        'This community has reached its invitation limit. Please try again later',
        'Please wait a minute before sending another invitation','The invitation could not be confirmed. Please try again in a minute.']);
      if(safe.has(message))return res.status(message.startsWith('Please wait')?429:409).json({error:message});
      if(error instanceof Error&&'code' in error&&['42883','PGRST202'].includes(String(error.code)))
        return res.status(503).json({error:'Member management needs the latest database update. Please contact your administrator.'});
    }
    if(error instanceof Error&&'code' in error&&error.code==='P0429')return res.status(429).json({error:'You have sent 30 messages in this conversation. Please try again later.'});
    const auth=message==='Sign in required',denied=message==='Access denied';
    const safeCommunicationErrors=new Set(['Both members must consent before messaging','Message retry does not match original',
      'Notification cannot be retried','Message limit reached. Please wait one minute.']);
    if(['Messages must contain 1 to 2000 characters','Invalid message cursor','Message retry does not match original'].includes(message))return res.status(400).json({error:message});
    if(bodyIsCommunication(req.body)&&safeCommunicationErrors.has(message))return res.status(409).json({error:message});
    if(bodyIsIntroResponse(req.body)&&['Contribution capacity reached','Contribution is no longer active'].includes(message))
      return res.status(409).json({error:message});
    // Internal errors never echo SQL, credentials, personal data or provider output.
    return res.status(auth?401:denied?403:error instanceof z.ZodError?400:503)
      .json({error:auth||denied?message:error instanceof z.ZodError?'Please check the submitted information':'Could not save or load your information. Please try again.'});
  }
}
function bodyIsCommunication(body:unknown):boolean {
  return typeof body==='object'&&body!==null&&'action' in body&&body.action==='communications';
}
function bodyIsIntroResponse(body:unknown):boolean {
  return typeof body==='object'&&body!==null&&'action' in body&&['respond','accept-intro','decline-intro'].includes(String(body.action));
}
