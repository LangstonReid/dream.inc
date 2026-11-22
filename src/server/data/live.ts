import {checked,db,requireMember,rpc} from './client.js';
import {getOrganizerMatches} from './matching.js';
import {matchingMinMembers} from '../config.js';
import {displayIntroductionReason,displayReason} from '../matching/reason-display.js';

export async function resolveScope(key:string,includeInactive=false){
  if(/^[0-9a-f-]{36}$/i.test(key)){
    const scope=checked(await db().from('scopes').select('id,event_id,active,matching_paused,matching_min_members,events(archived_at)').eq('id',key).maybeSingle());
    if(scope&&(scope.active||includeInactive)&&!(scope.events as {archived_at?:string|null}|null)?.archived_at)return scope;
  }
  const eventQuery=db().from('events').select('id').eq('legacy_id',key).is('archived_at',null);
  const event=checked(await (includeInactive?eventQuery:eventQuery.eq('active',true)).maybeSingle());
  if(!event)throw Error('Community not found');
  const scopeQuery=db().from('scopes').select('id,event_id,active,matching_paused,matching_min_members').eq('event_id',event.id);
  const scope=checked(await (includeInactive?scopeQuery:scopeQuery.eq('active',true)).single());
  return scope!;
}
export async function organizerMatches(actor:string,key:string,band:number){
  const scope=await resolveScope(key,true);
  // An inactive, unarchived event still has counts, without new match cards.
  if(!scope.active)await requireMember(actor,scope.id,true);
  const result=scope.active?await getOrganizerMatches(actor,scope.id,band):{pairs:[],pending:0};
  const [completed, accepted, unlocked]=await Promise.all([
    db().from('scope_memberships').select('person_id',{count:'exact',head:true})
      .eq('scope_id',scope.id).is('left_at',null).not('onboarding_completed_at','is',null),
    db().from('matches').select('id',{count:'exact',head:true})
      .eq('scope_id',scope.id).not('accepted_by_organizer_id','is',null),
    db().from('matches').select('id',{count:'exact',head:true})
      .eq('scope_id',scope.id).not('unlocked_at','is',null),
  ]);
  if(completed.error||accepted.error||unlocked.error)throw Error('Could not load event counts');
  const ids=[...new Set((result.pairs??[]).flatMap(p=>[p.person_a,p.person_b]))];
  const people=ids.length?checked(await db().from('people').select('id,auth_user_id,first_name,last_name').in('id',ids))??[]:[];
  const names=Object.fromEntries(people.map(p=>[p.auth_user_id??p.id,`${p.first_name} ${p.last_name}`.trim()]));
  const identity=new Map(people.map(p=>[p.id,p.auth_user_id??p.id]));
  const scoreIds=(result.pairs??[]).flatMap(p=>[p.best_ab_score_id,p.best_ba_score_id]).filter(Boolean);
  const scores=scoreIds.length?checked(await db().from('match_scores').select('id,reason').in('id',scoreIds))??[]:[];
  const reasons=new Map(scores.map(s=>[s.id,displayReason(s.reason)]));
  const minimumMembers=scope.matching_min_members??matchingMinMembers();
  const meetsFloor=(completed.count??0)>=minimumMembers;
  return {scope:scope.id,completed:completed.count??0,minimumMembers,pending:result.pending,names,
    matchingPaused:!scope.active||scope.matching_paused,matchesMade:accepted.count??0,introsAccepted:unlocked.count??0,
    pairs:!meetsFloor?[]:(result.pairs??[]).map(p=>({...p,aId:identity.get(p.person_a)??p.person_a,bId:identity.get(p.person_b)??p.person_b,
      reason:reasons.get(p.best_ab>=p.best_ba?p.best_ab_score_id:p.best_ba_score_id)??''}))};
}
// Public invite preview: canonical categories only, never profile prose or IDs.
const previews=new Map<string,{until:number;rows:{summary:string;prescore:number}[]}>();
export async function publicRoomPreview(key:string){
  const cached=previews.get(key);if(cached&&cached.until>Date.now())return cached.rows;
  const rows=await rpc<{summary:string;prescore:number}[]>('room_preview',{p_event:key});
  previews.set(key,{until:Date.now()+60000,rows});return rows;
}
export function attendeeIntroRows(actor:string){
  return rpc<Array<Record<string,unknown>&{id:string;unlocked:boolean;direction:'help-you'|'help-other';email:string|null;explanation:string}>>(
    'attendee_intro_matches',{p_actor:actor});
}
export async function attendeeMatches(actor:string){
  const rows=await attendeeIntroRows(actor);
  if(!rows.length)return [];
  const unlocked=rows.filter(row=>row.unlocked).map(row=>row.id);
  // Enrich only match IDs already authorized by the attendee projection.
  const [matches,conversations]=await Promise.all([
    db().from('matches').select('id,scope_id,person_a,person_b').in('id',rows.map(row=>row.id)).then(checked),
    unlocked.length?db().from('conversations').select('id,match_id,conversation_messages(count)').in('match_id',unlocked).then(checked):null,
  ]);
  const metadata=matches??[];
  const pairKey=(row:{scope_id:string;person_a:string;person_b:string})=>`${row.scope_id}:${row.person_a}:${row.person_b}`;
  const scopes=[...new Set(metadata.map(row=>row.scope_id))];
  const pairRows=scopes.length?checked(await db().from('pair_scores').select('scope_id,person_a,person_b')
    .in('scope_id',scopes).eq('reciprocal',true).or(`person_a.eq.${actor},person_b.eq.${actor}`))??[]:[];
  const reciprocalKeys=new Set(pairRows.map(pairKey));
  const matchKeys=new Map(metadata.map(row=>[row.id,pairKey(row)]));
  const threads=new Map((conversations??[]).map(row=>[row.match_id,row]));
  return rows.map(row=>{
    const thread=row.unlocked?threads.get(row.id):undefined;
    return {...row,conversationId:thread?.id??null,
      hasMessages:!!thread?.conversation_messages?.some((message:{count:number|string})=>Number(message.count)>0),
      reciprocal:reciprocalKeys.has(matchKeys.get(row.id)??''),
      explanation:displayIntroductionReason(row.explanation)};
  });
}
export async function respondToMatch(actor:string,id:string,accept:boolean){
  await rpc('respond_to_match',{p_actor:actor,p_match:id,p_accept:accept});
}
