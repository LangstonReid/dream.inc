import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {z} from 'zod';
import type {APIRequest,APIResponse} from './http.js';
import {authenticate,ensurePerson} from './data/client.js';
import {eventBrandingTarget,eventLogoUrl,putEventLogo,readEventMark,removeEventLogo,saveEventBranding} from './data/event-branding.js';
import {relationalEnabled} from './config.js';

export const logoLimit=2*1024*1024;
const clean=(max:number)=>z.string().trim().max(max).refine(s=>!/[\u0000-\u001f\u007f]/.test(s));
const calendarDate=z.string().refine(s=>{
  if(s==='')return true;
  if(!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(s))return false;
  const value=new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(value.getTime())&&value.toISOString().slice(0,10)===s;
});
export const eventDetailsInput=z.object({name:clean(200).refine(s=>s.length>=3),host:clean(100).refine(s=>s.length>=3),
  hostLine:clean(160),location:clean(200),eventDate:calendarDate,dateOverride:clean(100)}).strict();
export function eventDetails(input:z.infer<typeof eventDetailsInput>){
  const dateLabel=input.dateOverride||(input.eventDate
    ? new Intl.DateTimeFormat('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'})
      .format(new Date(`${input.eventDate}T00:00:00Z`)):'Date to be announced');
  return {...input,dateLabel};
}
const action=z.object({
  eventId:z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/i),
  details:eventDetailsInput.optional(),
  logo:z.union([z.string().min(4).max(Math.ceil(logoLimit/3)*4),z.null()]).optional(),
}).strict().refine(v=>v.details!==undefined||v.logo!==undefined);

export async function decodeEventLogo(base64:string):Promise<Buffer>{
  if(base64.length%4!==0||base64.length>Math.ceil(logoLimit/3)*4||!/^[a-z0-9+/]+={0,2}$/i.test(base64))
    throw Error('Choose a PNG, JPG or WebP up to 2 MB.');
  const bytes=Buffer.from(base64,'base64');
  if(!bytes.length||bytes.length>logoLimit)throw Error('Choose a PNG, JPG or WebP up to 2 MB.');
  const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  const webp=bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
  if(!png&&!jpg&&!webp)throw Error('Choose a PNG, JPG or WebP up to 2 MB.');
  const decoder=sharp(bytes,{failOn:'warning',limitInputPixels:16_000_000});
  const metadata=await decoder.metadata();
  if((png&&metadata.format!=='png')||(jpg&&metadata.format!=='jpeg')||(webp&&metadata.format!=='webp'))
    throw Error('This image could not be opened.');
  const result=await decoder.autoOrient().resize({width:512,height:512,fit:'inside',withoutEnlargement:true}).png().toBuffer();
  if(result.length>logoLimit)throw Error('This image is too large.');
  return result;
}

const production={
  enabled:relationalEnabled,authenticate,ensurePerson,target:eventBrandingTarget,save:saveEventBranding,
  put:putEventLogo,remove:removeEventLogo,
  logoUrl:eventLogoUrl,readMark:readEventMark,
};
export function createEventBrandingHandler(deps:typeof production=production){
  return async(req:APIRequest,res:APIResponse)=>{
    res.setHeader('Cache-Control','no-store');
    if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
    if(!deps.enabled())return res.status(503).json({error:'Event settings are not available right now.'});
    const parsed=action.safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:'Check the event details and choose a PNG, JPG or WebP up to 2 MB.'});
    const {eventId,details,logo}=parsed.data;
    let actor:string;
    try{
      const user=await deps.authenticate(String(req.headers.authorization??'').replace(/^Bearer /i,''));
      if(!user.email_confirmed_at)throw Error();
      actor=await deps.ensurePerson(user);
    }catch{return res.status(401).json({error:'Sign in as an organizer to make changes.'});}
    try{
      const target=await deps.target(actor,eventId);
      if(!target)return res.status(403).json({error:'You cannot edit this event.'});
      let path:string|null=null;
      if(typeof logo==='string'){
        let image:Buffer;
        try{image=await decodeEventLogo(logo);}
        catch{return res.status(400).json({error:'This image could not be opened. Choose a PNG, JPG or WebP up to 2 MB.'});}
        path=`${target.organizationId}/${target.eventId}/${randomUUID()}.png`;
        await deps.put(path,image);
      }
      const saved=await deps.save(actor,eventId,details?eventDetails(details):null,logo!==undefined,path,target.logoPath);
      if(!saved){
        if(path)await deps.remove(path).catch(()=>undefined);
        return res.status(403).json({error:'You cannot edit this event.'});
      }
      if(logo!==undefined&&saved.oldLogoPath)await deps.remove(saved.oldLogoPath).catch(()=>
        process.stderr.write('[event logo] previous logo could not be removed from storage\n'));
      return res.status(200).json({data:saved.event});
    }catch(error){
      // On a lost database acknowledgement, leave the new object alone. The
      // event may already reference it. Never break a working logo on retry.
      if(typeof error==='object'&&error!==null&&'code' in error&&error.code==='40001')
        return res.status(409).json({error:'The event logo changed. Reload and try again.'});
      return res.status(503).json({error:'Could not save the event. Please try again.'});
    }
  };
}

export async function publicEventLogo(key:string,deps:typeof production=production){
  if(!deps.enabled()||!/^[a-z0-9][a-z0-9-]{0,99}$/i.test(key))return null;
  const mark=await deps.readMark(key);
  if(!mark||mark.archivedAt)return null;
  const url=deps.logoUrl(mark.eventLogoPath);
  if(url)return {url};
  // Only two ASCII characters ever enter this fixed SVG. Uploaded SVG is never accepted.
  const letters=(mark.logoText??mark.name??'D').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,2)||'D';
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" rx="18" fill="#5b3fe3"/><text x="40" y="52" text-anchor="middle" font-family="sans-serif" font-size="30" fill="white">${letters}</text></svg>`;
  const image=await sharp(Buffer.from(svg)).png().toBuffer();
  return {image};
}
