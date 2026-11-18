import {checked,db,rpc} from './client.js';
import {SCORER_VERSION} from '../config.js';
import {validateScoreBatch,ScoreValidationError} from '../ai/scoring-validation.js';
import type {ScoredCandidate} from '../ai/types.js';

export interface ScoreBatch {
  id:string;scope_id:string;dream_entry_id:string;dream_version_id:string;candidate_ids:string[];
  status:string;validation_failures:number;failure_code:string|null;
}
export interface BatchLease {id:string;lease_token:string;format_retry:boolean}
export async function claimScoreBatch(scope:string,dream:string,ids:string[]):Promise<BatchLease|undefined>{
  return (await rpc<BatchLease[]>('claim_score_batch',{
    p_scope:scope,p_dream:dream,p_scorer:SCORER_VERSION,p_candidates:ids,
  }))[0];
}
export async function failScoreBatch(lease:BatchLease){
  return rpc<'retry_pending'|'skipped'>('fail_score_batch',{p_id:lease.id,p_lease:lease.lease_token});
}
export async function releaseScoreBatch(lease:BatchLease){
  await rpc('release_score_batch',{p_id:lease.id,p_lease:lease.lease_token});
}
export async function renewScoreBatch(lease:BatchLease){
  checked(await db().from('score_batches').update({locked_at:new Date().toISOString()})
    .eq('id',lease.id).eq('lease_token',lease.lease_token).eq('status','running'));
}
export async function writeScoreBatch(lease:BatchLease,ids:string[],rows:ScoredCandidate[]){
  const scores=validateScoreBatch(rows,ids);
  try{await rpc('write_score_batch',{p_id:lease.id,p_lease:lease.lease_token,p_scores:scores});}
  catch(error){
    if(error instanceof Error&&/^Invalid score batch (response|dimensions|candidate tokens)$/.test(error.message))
      throw new ScoreValidationError('storage_validation');
    throw error;
  }
}
export async function scoreBatchStatus(scope:string,dream?:string,entryId?:string):Promise<ScoreBatch[]>{
  let query=db().from('score_batches').select('id,scope_id,dream_entry_id,dream_version_id,candidate_ids,status,validation_failures,failure_code')
    .eq('scope_id',scope).eq('scorer_version',SCORER_VERSION).order('created_at');
  if(dream)query=query.eq('dream_version_id',dream);
  if(entryId)query=query.eq('dream_entry_id',entryId);
  return checked(await query)??[];
}
export async function batchCandidateRows(batch:ScoreBatch){
  return checked(await db().from('match_scores').select('give_version_id,prescore,prescore_parts')
    .eq('dream_version_id',batch.dream_version_id).eq('scorer_version',SCORER_VERSION)
    .eq('status','current').in('give_version_id',batch.candidate_ids))??[];
}
