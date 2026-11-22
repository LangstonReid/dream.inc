import {createHash,createHmac,randomUUID} from 'node:crypto';
import {z} from 'zod';
import {relationalEnabled} from './config.js';
import {authenticate,rpc} from './data/client.js';
import {endEmailAuthSession,mintEmailAuthSession,type EmailAuthSession} from './data/email-sign-in.js';
import type {APIRequest,APIResponse} from './http.js';
import type {NotificationMail,NotificationTransport} from './notifications.js';
import {notificationSettings} from './notification-settings.js';

export const emailSignInEnabled=()=>relationalEnabled()&&process.env.DREAM_EMAIL_SIGN_IN_ENABLED==='true';
const destinationPattern=/^\/(?:profile|(?:matches|messages)\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;
const tokenSchema=z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const request=z.discriminatedUnion('action',[
  z.object({action:z.literal('inspect'),token:tokenSchema}).strict(),
  z.object({action:z.literal('continue'),token:tokenSchema,switchAccount:z.boolean()}).strict(),
  z.object({action:z.literal('sign-out-everywhere')}).strict(),
]);
type Grant={status:'claimed';id:string;authUserId:string;email:string;destination:string};
type Access=Grant|{status:'preview';firstName:string;switchAccount:boolean}|{status:'direct';destination:string}
  |{status:'replace';id:string;maskedEmail:string}|{status:'unavailable'|'busy'|'limited'};
type Replacement={id:string;person_id:string;scope_id:string;destination:string;email:string;first_name:string;attempt:number};
type RPC=typeof rpc;

function tokenFor(id:string,key:string){
  if(key.length<32)throw new Error('Email sign-in requires a secure session secret');
  return createHmac('sha256',key).update(`dream:attendee-email:v1:${id}`).digest('base64url');
}
export const emailLinkDigest=(token:string)=>createHash('sha256').update(token).digest('hex');

export function attendeeEmailLinks(query:RPC=rpc,key=()=>process.env.SESSION_SECRET??''){
  const issue=async(input:{source:string;personId:string;scopeId?:string;destination:string;to:string;origin:string})=>{
    if(!destinationPattern.test(input.destination))throw new Error('Unsupported email destination');
    const id=randomUUID(),secret=key();
    const row=await query<{id:string;digest:string}|null>('issue_attendee_email_link',{
      p_id:id,p_digest:emailLinkDigest(tokenFor(id,secret)),p_source:input.source,p_person:input.personId,
      p_scope:input.scopeId??null,p_destination:input.destination,p_to:input.to,
    });
    if(!row)return null;
    const value=tokenFor(row.id,secret);
    return emailLinkDigest(value)===row.digest?new URL(`/auth/email#${value}`,input.origin).href:null;
  };
  return {
    issue,
    access:(token:string,user:string|null,claim:string|null,switchAccount:boolean)=>
      query<Access>('access_attendee_email_link',{p_digest:emailLinkDigest(token),p_user:user,p_claim:claim,p_switch:switchAccount}),
    finish:(id:string,claim:string,success:boolean)=>
      query<boolean>('finish_attendee_email_link',{p_id:id,p_claim:claim,p_success:success}),
    beginLogout:(user:string,attempt:string)=>query<boolean>('begin_attendee_global_logout',{p_user:user,p_attempt:attempt}),
    finishLogout:(user:string,attempt:string)=>query<void>('finish_attendee_global_logout',{p_user:user,p_attempt:attempt}),
    async replacements(transport:NotificationTransport,settings:{from:string;matchesUrl:string},id?:string){
      let sent=false;
      for(const row of await query<Replacement[]>('claim_attendee_email_replacements',{p_id:id??null})){
        let submitted=false;
        try{
          const href=await issue({source:`replacement:${row.id}`,personId:row.person_id,scopeId:row.scope_id,
            destination:row.destination,to:row.email,origin:settings.matchesUrl});
          if(href){
            const label='Continue to Dream';
            const text=`Here is your fresh link to Dream.\n\n${label}: ${href}\n\nThis link can sign you in once. If you did not request it, you can ignore this email.`;
            // href is composed solely from the configured app origin and a URL-safe token.
            await transport({from:`Dream <${settings.from}>`,to:[row.email],subject:'Your fresh link to Dream',text,
              html:`<div style="font-family:Arial,sans-serif"><p>Here is your fresh link to Dream.</p><p><a href="${href.replaceAll('&','&amp;').replaceAll('"','&quot;')}">${label}</a></p><p>This link can sign you in once. If you did not request it, you can ignore this email.</p></div>`},
              `dream-email-link-replacement-${row.id}`);
            submitted=true;sent=true;
          }
        }catch{ /* Keep the scheduled retry, with the same provider idempotency key. */ }
        try{
          await query('finish_attendee_email_replacement',{p_id:row.id,p_attempt:row.attempt,p_sent:submitted});
        }catch{ /* Transport acceptance is still known; a later retry is deduplicated. */ }
      }
      return sent;
    },
  };
}
const links=attendeeEmailLinks();

// Rendered mail snapshots retain ordinary URLs. Attach the stable credential
// only immediately before transport, so neither outbox stores a bearer token.
export async function withAttendeeEmailLink(mail:NotificationMail,input:{
  source:string;personId:string;scopeId?:string;destination:string;origin:string;
}):Promise<NotificationMail>{
  if(!emailSignInEnabled())return mail;
  const plain=new URL(input.destination,input.origin).href;
  if(!mail.text.includes(plain)&&!mail.html.includes(plain))return mail;
  const href=await links.issue({...input,to:mail.to[0]});
  return href?{...mail,text:mail.text.replaceAll(plain,href),html:mail.html.replaceAll(plain,href)}:mail;
}

export async function dispatchEmailLinkReplacements(transport:NotificationTransport){
  if(emailSignInEnabled())await links.replacements(transport,notificationSettings());
}

export interface EmailLinkDependencies {
  enabled:()=>boolean; origin:()=>string;
  links:ReturnType<typeof attendeeEmailLinks>;
  identity:(token:string)=>Promise<{id:string}>;
  mint:(grant:Grant)=>Promise<EmailAuthSession>;
  endSession:(token:string,scope:'global'|'local')=>Promise<void>;
  replace:(id:string)=>Promise<boolean>;
}
export function createEmailLinkHandler(transport:NotificationTransport,overrides:Partial<EmailLinkDependencies>={}){
  const deps:EmailLinkDependencies={
    enabled:emailSignInEnabled,origin:()=>new URL(process.env.DREAM_APP_URL??'').origin,links,
    identity:authenticate,mint:mintEmailAuthSession,endSession:endEmailAuthSession,
    replace:id=>links.replacements(transport,notificationSettings(),id),...overrides,
  };
  return async(req:APIRequest,res:APIResponse)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    if(req.method!=='POST')return res.status(405).json({status:'unavailable'});
    const body=request.safeParse(req.body);
    if(!body.success)return res.status(400).json({status:'unavailable'});
    try{
      if(!relationalEnabled()&&!overrides.enabled)return res.status(404).json({status:'unavailable'});
      const origin=req.headers.origin;
      // Configured, trusted app origin only. No wildcard proxy/Host trust.
      if(!origin||(origin!==deps.origin()&&origin!==process.env.DREAM_EMAIL_LOGOUT_PREVIEW_ORIGIN)
          ||req.headers['sec-fetch-site']==='cross-site')
        return res.status(403).json({status:'unavailable'});
      if(body.data.action!=='sign-out-everywhere'&&origin!==deps.origin())
        return res.status(403).json({status:'unavailable'});
      const credential=typeof req.headers.authorization==='string'?req.headers.authorization.match(/^Bearer (.+)$/i)?.[1]:undefined;
      let user:string|null=null;
      if(credential){
        try{user=(await deps.identity(credential)).id;}
        catch{return res.status(401).json({status:'unavailable'});}
      }
      if(body.data.action==='sign-out-everywhere'){
        if(!user||!credential)return res.status(401).json({status:'unavailable'});
        const attempt=randomUUID();
        let fenced=false;
        try{
          fenced=await deps.links.beginLogout(user,attempt);
          if(!fenced)return res.status(409).json({status:'busy'});
        }catch(error){
          // Allows the explicit control before installing the migration,
          // but never ignores a failure with password-free links enabled.
          if(deps.enabled()||!(error instanceof Error&&'code' in error&&error.code==='PGRST202'))throw error;
        }
        try{await deps.endSession(credential,'global');}
        finally{if(fenced)await deps.links.finishLogout(user,attempt);}
        return res.status(200).json({status:'signed-out'});
      }
      if(!deps.enabled())return res.status(404).json({status:'unavailable'});
      const pressing=body.data.action==='continue',claim=pressing?randomUUID():null;
      const state=await deps.links.access(body.data.token,user,claim,
        body.data.action==='continue'&&body.data.switchAccount);
      if(state.status==='claimed'&&claim){
        let session:EmailAuthSession|undefined;
        try{
          session=await deps.mint(state);
          if(await deps.links.finish(state.id,claim,true))
            return res.status(200).json({status:'session',destination:state.destination,userId:state.authUserId,session});
        }catch{
          await deps.links.finish(state.id,claim,false).catch(()=>undefined);
          if(!session)return res.status(503).json({status:'retry'});
        }
        if(session)await deps.endSession(session.access_token,'local').catch(()=>undefined);
        return res.status(409).json({status:'unavailable'});
      }
      if(state.status==='replace'){
        const sent=await deps.replace(state.id).catch(()=>false);
        return res.status(200).json(sent?{status:'resent',maskedEmail:state.maskedEmail}:{status:'wait'});
      }
      if(state.status==='claimed')return res.status(503).json({status:'retry'});
      return res.status(200).json(state);
    }catch{
      req.log?.error({event:'attendee_email_link_error'},'Email sign-in request failed');
      return res.status(503).json({status:'retry'});
    }
  };
}
