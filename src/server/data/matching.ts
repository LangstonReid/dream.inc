import { checked,db,rpc,requireMember } from './client.js';
import { SCORER_VERSION } from '../config.js';
export interface CandidateRow {give_version_id:string;give_person_id:string;prescore:number;parts:Record<string,unknown>}
export async function candidates(version:string) {return rpc<CandidateRow[]>('candidate_gives',{p_dream_version_id:version,p_k:null});}
export async function persistPrescores(scope:string,dream:string,rows:CandidateRow[]) {
  // ignoreDuplicates is essential: a cached paid score must never become null.
  if(rows.length)checked(await db().from('match_scores').upsert(rows.map(r=>({scope_id:scope,dream_version_id:dream,give_version_id:r.give_version_id,
    prescore:r.prescore,prescore_parts:r.parts,llm_score:null,scorer_version:SCORER_VERSION})),
    {onConflict:'dream_version_id,give_version_id,scorer_version',ignoreDuplicates:true}));
}
export async function unscored(dream:string,ids:string[]) {
  if(!ids.length)return [];
  return checked(await db().from('match_scores').select('id,give_version_id,prescore,prescore_parts')
    .eq('dream_version_id',dream).eq('scorer_version',SCORER_VERSION).eq('status','current').is('llm_score',null).in('give_version_id',ids))??[];
}
export async function versionTexts(ids:string[]) {
  if(!ids.length)return [];
  return checked(await db().from('entry_versions').select('id,accepted_text').in('id',ids))??[];
}
export async function recomputePairs(scope:string) {return rpc('recompute_scope_pairs',{p_scope:scope});}
export async function scopeDreams(scope:string) {
  return checked(await db().from('entries').select('id,current_version_id').eq('scope_id',scope).eq('side','dream').eq('state','active'))??[];
}
export async function entryForJob(id:string) {
  return checked(await db().from('entries').select('*,entry_versions!entries_current_version(*)').eq('id',id).maybeSingle());
}
export async function getRoomPreview(personId:string,scopeId:string) {
  await requireMember(personId,scopeId);
  const own=checked(await db().from('entries').select('current_version_id').eq('scope_id',scopeId).eq('person_id',personId).eq('side','dream').eq('state','active'));
  const ranked=new Map<string,{summary:string;prescore:number}>();
  for(const e of own??[]){
    const rows=await candidates(e.current_version_id);
    const labels=checked(await db().from('entry_labels').select('entry_version_id,category,modality').in('entry_version_id',rows.map(r=>r.give_version_id)))??[];
    const lookup=new Map(labels.map(v=>[v.entry_version_id,`Offers ${v.modality.replaceAll('_',' ')} related to ${v.category.replaceAll('_',' ')}.`]));
    for(const r of rows){
      if(r.parts.mirror)continue;
      // Use only canonical enums, never free text that might contain names,
      // emails, phone numbers or hidden personal identifiers.
      const summary=String(lookup.get(r.give_version_id)??'Offers a conversation.');
      if(!ranked.has(summary)||ranked.get(summary)!.prescore<r.prescore)ranked.set(summary,{summary,prescore:r.prescore});
    }
  }
  return [...ranked.values()].sort((a,b)=>b.prescore-a.prescore).slice(0,20);
}
export async function getOrganizerMatches(actor:string,scope:string,band:number) {
  await requireMember(actor,scope,true);
  const pairs=await rpc<OrganizerPair[]>('organizer_match_cards',{p_actor:actor,p_scope:scope,p_band:band});
  // Only pair_scores drives ranking; version text lookup is a separate
  // authorized projection, never a client read of raw match_scores.
  // Scope-wide recomputation and intro lease jobs do not score entry batches.
  const pending=checkedCount(await db().from('scoring_jobs').select('id',{count:'exact',head:true}).eq('scope_id',scope)
    .in('status',['queued','running']).in('kind',['score_entry','relabel_entry','retry_score_batches']));
  return {pairs,pending,queuedAndRunning:pending};
}
interface OrganizerPair {
  person_a:string;person_b:string;best_ab:number;best_ba:number;best_ab_score_id:string|null;best_ba_score_id:string|null;
  headline_score:number;status:string;computed_at:string;filled:boolean;
  organizer_status:'Suggested'|'Intro sent'|'One said yes'|'Introduced'|'Passed';
}
function checkedCount(r:{count:number|null;error:{message:string}|null}){if(r.error)throw new Error(r.error.message);return r.count??0;}
export async function acceptPair(actor:string,scope:string,a:string,b:string) {
  await requireMember(actor,scope,true);
  return rpc<string>('pair_action',{p_actor:actor,p_scope:scope,p_a:a,p_b:b,p_action:'accept'});
}
export async function skipPair(actor:string,scope:string,a:string,b:string) {
  await requireMember(actor,scope,true);
  return rpc('pair_action',{p_actor:actor,p_scope:scope,p_a:a,p_b:b,p_action:'skip'});
}
export async function markSeen(actor:string,scope:string,a:string,b:string) {
  await requireMember(actor,scope,true);
  return rpc('pair_action',{p_actor:actor,p_scope:scope,p_a:a,p_b:b,p_action:'seen'});
}
export async function matchForIntro(id:string) {
  const match=checked(await db().from('matches').select('*').eq('id',id).single());
  if(!match)throw new Error('Match not found');
  const [versions,people]=await Promise.all([
    db().from('entry_versions').select('id,accepted_text,entries!entry_versions_entry_id_fkey!inner(person_id,side)').in('id',[match.matched_dream_version_id,match.matched_give_version_id]).then(checked),
    db().from('people').select('id,first_name').in('id',[match.person_a,match.person_b]).then(checked),
  ]);
  const names=new Map((people??[]).map(person=>[person.id,person.first_name?.trim().split(/\s+/)[0]]));
  const find=(id:string)=>{
    const row=versions?.find(version=>version.id===id);
    const entry=row?.entries as unknown as {person_id:string;side:'dream'|'give'}|undefined;
    const first=entry&&names.get(entry.person_id);
    if(!row?.accepted_text||!entry||!first)throw Error('Matched text or first name unavailable');
    return {text:row.accepted_text,first,side:entry.side};
  };
  const dream=find(match.matched_dream_version_id),give=find(match.matched_give_version_id);
  return {match,input:{dream:dream.text,give:give.text,dreamer:dream.first,giver:give.first,counterpartSide:give.side}};
}
export async function saveIntro(id:string,text:string) {checked(await db().from('matches').update({intro_text:text}).eq('id',id).is('intro_text',null));}
export async function pendingIntros(scope:string) {
  return rpc<{id:string}[]>('claim_pending_intros',{p_scope:scope});
}
export async function claimIntro(scope:string,id:string) {
  return (await rpc<{id:string}[]>('claim_pending_intros',{p_scope:scope,p_match:id})).length>0;
}
export async function releaseIntro(id:string) {
  checked(await db().from('matches').update({intro_claimed_at:null}).eq('id',id).is('intro_text',null));
}
