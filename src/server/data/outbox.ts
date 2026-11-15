import {checked,db,rpc} from './client.js';
export interface Notice {id:string;person_id:string;match_id:string;kind:'message'|'introduction';locked_at:string}
export const claimNotifications=()=>rpc<Notice[]>('claim_notifications');
export async function finishNotification(n:Notice,status:string,failure:string|null,providerId?:string) {
  checked(await db().from('notification_outbox').update({status,failure,provider_id:providerId??null})
    .eq('id',n.id).eq('status','sending').eq('locked_at',n.locked_at));
}
export async function notificationRecipient(n:Notice):Promise<string|null> {
  const pref=checked(await db().from('notification_preferences').select('*').eq('person_id',n.person_id).maybeSingle());
  const match=checked(await db().from('matches').select('*').eq('id',n.match_id).single());
  if(!match)throw Error('Conversation unavailable');
  const memberships=checked(await db().from('scope_memberships').select('person_id').eq('scope_id',match.scope_id)
    .in('person_id',[match.person_a,match.person_b]).is('left_at',null))??[];
  if(!pref || !(n.kind==='message'?pref.email_messages:pref.email_introductions) || match.blocked_by ||
    match.declined_by_a_at || match.declined_by_b_at || memberships.length!==2 ||
    (n.kind==='message'&&!match.unlocked_at))return null;
  const person=checked(await db().from('people').select('email').eq('id',n.person_id).single());
  if(!person?.email)throw Error('No email address');
  return person.email;
}
