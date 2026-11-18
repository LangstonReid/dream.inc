import {providerForScope} from '../ai/index.js';
import {candidates,persistPrescores,unscored,versionTexts,recomputePairs,scopeDreams,entryForJob,matchForIntro,saveIntro,pendingIntros} from '../data/matching.js';
import {hydrateVersion} from '../data/hydration.js';
import type {Job} from '../data/jobs.js';
import {relabelEntry} from '../data/relabel.js';
import {runScoreBatch,resumeScoreBatches} from './score-batches.js';

export async function scoreDream(scope:string,version:string,k=15) {
  const rows=await candidates(version,k);
  await persistPrescores(scope,version,rows);
  const todo=await unscored(version,rows.slice(0,k).map(r=>r.give_version_id));
  const texts=await versionTexts([version,...todo.map(t=>t.give_version_id)]);
  const lookup=new Map(texts.map(t=>[t.id,t.accepted_text]));
  const provider=providerForScope(scope);
  for(let i=0;i<todo.length;i+=15){
    const batch=todo.slice(i,i+15).map(r=>({candidateId:r.give_version_id,text:String(lookup.get(r.give_version_id)??''),prescore:r.prescore,parts:r.prescore_parts}));
    await runScoreBatch(scope,version,String(lookup.get(version)??''),batch,provider);
  }
}
export async function processJob(job:Job) {
  const e=job.entry_id?await entryForJob(job.entry_id):null;
  if(job.kind==='retry_score_batches'){
    if(e)try{await resumeScoreBatches(job.scope_id,undefined,Infinity,e.id);}
    finally{await recomputePairs(job.scope_id);}
    return;
  }
  if(job.kind==='relabel_entry'){
    if(e&&e.state!=='deleted')await relabelEntry(e);
    return;
  }
  if(e&&e.state==='active')await hydrateVersion(e);
  if(job.kind==='recompute_pairs'){
    await recomputePairs(job.scope_id);
    for(const row of await pendingIntros(job.scope_id)){
      const match=await matchForIntro(row.id);
      await saveIntro(row.id,await providerForScope(job.scope_id).writeIntro({dream:match.dream,give:match.give}));
    }
    return;
  }
  if(!e||e.state!=='active')return;
  // A changed give must be considered by each dream. A changed dream must
  // also refresh inbound mirror suggestions. Cached tuples avoid paid repeats.
  const dreams=e.side==='dream'?[{current_version_id:e.current_version_id}]:await scopeDreams(job.scope_id);
  try{
    for(const d of dreams)await scoreDream(job.scope_id,d.current_version_id);
  } finally {
    // Prescores remain useful even when budget prevents Stage B.
    await recomputePairs(job.scope_id);
  }
}
