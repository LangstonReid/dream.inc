import {checked,db,rpc} from './client.js';
import {privateIntroductionReason,type IntroductionContext} from '../notification-templates.js';
import {eventEmailBrand} from './event-branding.js';
export interface Notice {id:string;person_id:string;match_id:string;kind:'message'|'introduction'|'introduced'|'reminder';locked_at:string;attempts?:number}
export const claimNotifications=async()=>[
  ...await rpc<Notice[]>('claim_notifications'),
  ...await rpc<Notice[]>('claim_message_notifications'),
];
export const discoverNotifications=()=>rpc<void>('discover_introduction_notifications');
export const beginNotification=(n:Notice)=>rpc<boolean>('begin_notification',{p_id:n.id,p_locked_at:n.locked_at});
export async function finishNotification(n:Notice,status:string,failure:string|null,providerId?:string) {
  await rpc('finish_notification',{p_id:n.id,p_locked_at:n.locked_at,p_status:status,p_failure:failure,p_provider_id:providerId??null});
}
export async function notificationRecipient(n:Notice):Promise<string|null> {
  const pref=checked(await db().from('notification_preferences').select('*').eq('person_id',n.person_id).maybeSingle());
  const match=checked(await db().from('matches').select('*').eq('id',n.match_id).single());
  if(!match)throw Error('Conversation unavailable');
  const memberships=checked(await db().from('scope_memberships').select('person_id').eq('scope_id',match.scope_id)
    .in('person_id',[match.person_a,match.person_b]).is('left_at',null))??[];
  if((n.kind==='message'&&!pref?.email_messages) || match.blocked_by ||
    match.declined_by_a_at || match.declined_by_b_at || memberships.length!==2 ||
    (n.kind==='message'&&!match.unlocked_at))return null;
  const person=checked(await db().from('people').select('email').eq('id',n.person_id).single());
  if(!person?.email)throw Error('No email address');
  return person.email;
}

export async function introductionContext(n:Notice):Promise<IntroductionContext|null>{
  const match=checked(await db().from('matches').select('*').eq('id',n.match_id).single());
  if(!match||![match.person_a,match.person_b].includes(n.person_id))return null;
  if(match.blocked_by||match.declined_by_a_at||match.declined_by_b_at||!match.intro_text)return null;
  if(n.kind==='introduced'&&(!match.unlocked_at||!match.accepted_by_a_at||!match.accepted_by_b_at))return null;
  if(n.kind!=='introduced'&&match.unlocked_at)return null;
  if(n.kind==='reminder'&&(Date.now()-Date.parse(match.accepted_at)<72*60*60*1000||
    (n.person_id===match.person_a?match.accepted_by_a_at:match.accepted_by_b_at)))return null;
  const memberships=checked(await db().from('scope_memberships').select('person_id').eq('scope_id',match.scope_id)
    .in('person_id',[match.person_a,match.person_b]).is('left_at',null))??[];
  if(memberships.length!==2)return null;
  const scope=checked(await db().from('scopes').select('*').eq('id',match.scope_id).single());
  if(!scope?.active) return null;
  const event=scope.event_id?checked(await db().from('events').select('*').eq('id',scope.event_id).single()):null;
  const organizerId=event?.owner_id??match.accepted_by_organizer_id;
  const organizer=checked(await db().from('people').select('email,first_name,last_name').eq('id',organizerId).single());
  const people=checked(await db().from('people').select('id,first_name,last_name,email').in('id',[match.person_a,match.person_b]))??[];
  const a=people.find(p=>p.id===match.person_a),b=people.find(p=>p.id===match.person_b);
  if(!a||!b||!organizer?.email)throw Error('Introduction contact unavailable');
  const host=event?.presentation?.host||scope.branding?.organizerDisplayName||
    [organizer.first_name,organizer.last_name].filter(Boolean).join(' ');
  if(!host)throw Error('Event host name unavailable');
  const context:IntroductionContext={matchId:match.id,host,hostFirstName:host.trim().split(/\s+/)[0],reply_to:organizer.email,
    brand:event?eventEmailBrand(event):undefined,
    to:n.person_id===a.id?a.email:b.email,reason:match.intro_text,a,b};
  if(n.kind==='introduced'){
    const conversation=checked(await db().from('conversations').select('id').eq('match_id',match.id).single());
    if(!conversation)throw Error('Conversation link unavailable');
    context.conversationId=conversation.id;
  }else{
    // Intro prose may include names. Never let it bypass pre-consent privacy.
    context.reason=privateIntroductionReason(context.reason,[a,b]);
    context.a={id:a.id,first_name:a.first_name};context.b={id:b.id,first_name:b.first_name};
  }
  return context;
}
