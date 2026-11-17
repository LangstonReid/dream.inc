import {checked,db,requireMember,rpc} from './client.js';
import {getOrganizerMatches} from './matching.js';
import {matchingMinMembers} from '../config.js';

export async function resolveScope(key:string){
  if(/^[0-9a-f-]{36}$/i.test(key)){
    const scope=checked(await db().from('scopes').select('id,event_id,active').eq('id',key).maybeSingle());
    if(scope?.active)return scope;
  }
  const event=checked(await db().from('events').select('id').eq('legacy_id',key).eq('active',true).maybeSingle());
  if(!event)throw Error('Community not found');
  const scope=checked(await db().from('scopes').select('id,event_id,active').eq('event_id',event.id).eq('active',true).single());
  return scope!;
}
export async function organizerMatches(actor:string,key:string,band:number){
  const scope=await resolveScope(key);
  const result=await getOrganizerMatches(actor,scope.id,band);
  const completed=await db().from('scope_memberships').select('person_id',{count:'exact',head:true})
    .eq('scope_id',scope.id).is('left_at',null).not('onboarding_completed_at','is',null);
  if(completed.error)throw Error('Could not count completed members');
  const ids=[...new Set((result.pairs??[]).flatMap(p=>[p.person_a,p.person_b]))];
  const people=ids.length?checked(await db().from('people').select('id,auth_user_id,first_name,last_name').in('id',ids))??[]:[];
  const names=Object.fromEntries(people.map(p=>[p.auth_user_id??p.id,`${p.first_name} ${p.last_name}`.trim()]));
  const identity=new Map(people.map(p=>[p.id,p.auth_user_id??p.id]));
  const scoreIds=(result.pairs??[]).flatMap(p=>[p.best_ab_score_id,p.best_ba_score_id]).filter(Boolean);
  const scores=scoreIds.length?checked(await db().from('match_scores').select('id,reason').in('id',scoreIds))??[]:[];
  const reasons=new Map(scores.map(s=>[s.id,s.reason??'']));
  return {scope:scope.id,completed:completed.count??0,minimumMembers:matchingMinMembers(),pending:result.pending,names,
    pairs:(completed.count??0)<matchingMinMembers()?[]:(result.pairs??[]).map(p=>({...p,aId:identity.get(p.person_a)??p.person_a,bId:identity.get(p.person_b)??p.person_b,
      reason:reasons.get(p.best_ab>=p.best_ba?p.best_ab_score_id:p.best_ba_score_id)??''}))};
}
// Public invite preview: canonical categories only, never profile prose or IDs.
const previews=new Map<string,{until:number;rows:{summary:string;prescore:number}[]}>();
export async function publicRoomPreview(key:string){
  const cached=previews.get(key);if(cached&&cached.until>Date.now())return cached.rows;
  const rows=await rpc<{summary:string;prescore:number}[]>('room_preview',{p_event:key});
  previews.set(key,{until:Date.now()+60000,rows});return rows;
}
export async function attendeeMatches(actor:string){
  const memberships=checked(await db().from('scope_memberships').select('scope_id').eq('person_id',actor).is('left_at',null))??[];
  if(!memberships.length)return [];
  const matches=checked(await db().from('matches').select('*').in('scope_id',memberships.map(m=>m.scope_id))
    .or(`person_a.eq.${actor},person_b.eq.${actor}`).order('created_at',{ascending:false}).limit(500))??[];
  const visible=matches.filter(m=>!m.blocked_by&&(m.person_a===actor?!m.declined_by_a_at:!m.declined_by_b_at));
  if(!visible.length)return [];
  const versions=checked(await db().from('entry_versions').select('id,entry_id,accepted_text')
    .in('id',visible.flatMap(m=>[m.matched_dream_version_id,m.matched_give_version_id])))??[];
  const entries=checked(await db().from('entries').select('id,person_id').in('id',versions.map(v=>v.entry_id)))??[];
  const otherIds=[...new Set(visible.map(m=>m.person_a===actor?m.person_b:m.person_a))];
  const people=checked(await db().from('people').select('id,first_name,last_name').in('id',otherIds))??[];
  const scopes=checked(await db().from('scopes').select('id,event_id').in('id',memberships.map(m=>m.scope_id)))??[];
  const eventIds=scopes.map(s=>s.event_id).filter(Boolean);
  const events=eventIds.length?checked(await db().from('events').select('id,legacy_id').in('id',eventIds))??[]:[];
  const pairs=checked(await db().from('pair_scores').select('person_a,person_b,scope_id,headline_score')
    .in('scope_id',memberships.map(m=>m.scope_id)).or(`person_a.eq.${actor},person_b.eq.${actor}`).limit(500))??[];
  return visible.flatMap(m=>{
    const dream=versions.find(v=>v.id===m.matched_dream_version_id),give=versions.find(v=>v.id===m.matched_give_version_id);
    const ownDream=entries.find(e=>e.id===dream?.entry_id)?.person_id===actor;
    const other=people.find(p=>p.id===(m.person_a===actor?m.person_b:m.person_a));
    const event=events.find(e=>e.id===scopes.find(s=>s.id===m.scope_id)?.event_id);
    if(!dream||!give||!other||!event)return [];
    return [{id:m.id,eventId:event.legacy_id,personId:other.id,name:`${other.first_name} ${other.last_name}`.trim(),
      mine:ownDream?dream.accepted_text:give.accepted_text,theirs:ownDream?give.accepted_text:dream.accepted_text,
      direction:ownDream?'help-you':'help-other',explanation:m.intro_text??'',createdAt:m.created_at,
      score:pairs.find(p=>p.scope_id===m.scope_id&&p.person_a===m.person_a&&p.person_b===m.person_b)?.headline_score??0,
      accepted:!!(m.person_a===actor?m.accepted_by_a_at:m.accepted_by_b_at)}];
  });
}
export async function respondToMatch(actor:string,id:string,accept:boolean){
  await rpc('respond_to_match',{p_actor:actor,p_match:id,p_accept:accept});
}
