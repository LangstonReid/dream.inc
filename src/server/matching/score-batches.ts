import type {AIProvider,Candidate,ScoredCandidate} from '../ai/types.js';
import {ScoreValidationError,validateScoreBatch} from '../ai/scoring-validation.js';
import {providerForScope} from '../ai/index.js';
import {versionTexts} from '../data/matching.js';
import {claimScoreBatch,failScoreBatch,releaseScoreBatch,renewScoreBatch,writeScoreBatch,
  scoreBatchStatus,batchCandidateRows,type BatchLease} from '../data/score-batches.js';

export interface BatchDependencies {
  claim:(scope:string,dream:string,ids:string[])=>Promise<BatchLease|undefined>;
  fail:(lease:BatchLease)=>Promise<'retry_pending'|'skipped'>;
  release:(lease:BatchLease)=>Promise<void>;
  complete:(lease:BatchLease,ids:string[],scores:ScoredCandidate[])=>Promise<void>;
  renew?:(lease:BatchLease)=>Promise<void>;
  log:(event:{event:string;batch_id:string;outcome:string})=>void;
}
const dependencies:BatchDependencies={
  claim:claimScoreBatch,fail:failScoreBatch,release:releaseScoreBatch,complete:writeScoreBatch,renew:renewScoreBatch,
  log:event=>{process.stderr.write(`${JSON.stringify(event)}\n`);},
};

export async function runScoreBatch(scope:string,version:string,dream:string,candidates:Candidate[],
  provider:AIProvider,deps:BatchDependencies=dependencies){
  const ids=candidates.map(c=>c.candidateId),lease=await deps.claim(scope,version,ids);
  if(!lease)return 'unchanged' as const; // completed, skipped, stale or another live lease
  const heartbeat=deps.renew?setInterval(()=>{
    void deps.renew!(lease).catch(()=>deps.log({event:'score_batch_heartbeat',batch_id:lease.id,outcome:'failed'}));
  },60_000):undefined;
  heartbeat?.unref();
  try{
    const scores=validateScoreBatch(await provider.scoreCandidates(dream,candidates,{formatRetry:lease.format_retry}),ids);
    await deps.complete(lease,ids,scores);
    return 'completed' as const;
  }catch(error){
    if(error instanceof ScoreValidationError){
      const outcome=await deps.fail(lease);
      deps.log({event:'score_batch_validation',batch_id:lease.id,outcome});
      return outcome;
    }
    // Budget/provider/storage errors retain their original category, usage and
    // reservation liability. They never count as a formatting rejection.
    try{await deps.release(lease);}
    catch{deps.log({event:'score_batch_release',batch_id:lease.id,outcome:'failed'});}
    throw error;
  }finally{if(heartbeat)clearInterval(heartbeat);}
}

// Retry the saved batch IDs, never rebuild all of a Dream's candidate list.
// Also used by the bounded operator runner while QA jobs remain paused.
export async function resumeScoreBatches(scope:string,dream?:string,max=Infinity,entryId?:string){
  const pending=(await scoreBatchStatus(scope,dream,entryId)).filter(b=>!['completed','skipped'].includes(b.status));
  let operations=0;
  for(const batch of pending){
    if(operations>=max)break;
    const rows=await batchCandidateRows(batch);
    const texts=new Map((await versionTexts([batch.dream_version_id,...batch.candidate_ids]))
      .map(t=>[t.id,t.accepted_text]));
    const byId=new Map(rows.map(r=>[r.give_version_id,r]));
    const candidates=batch.candidate_ids.map(id=>({candidateId:id,text:String(texts.get(id)??''),
      prescore:byId.get(id)?.prescore??0,parts:byId.get(id)?.prescore_parts??{}}));
    // The database claim rejects superseded tuples before a provider is used.
    const outcome=await runScoreBatch(scope,batch.dream_version_id,String(texts.get(batch.dream_version_id)??''),
      candidates,providerForScope(scope));
    if(outcome!=='unchanged')operations++;
  }
  const remaining=(await scoreBatchStatus(scope,dream,entryId)).filter(b=>!['completed','skipped'].includes(b.status)).length;
  return {operations,remaining};
}
