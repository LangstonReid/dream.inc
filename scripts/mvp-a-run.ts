import {writeFile,readFile,mkdir,rmdir} from 'node:fs/promises';
import {db,checked} from '../src/server/data/client.js';
import {relabelEntry} from '../src/server/data/relabel.js';
import {scoreDream} from '../src/server/matching/pipeline.js';
import {recomputePairs} from '../src/server/data/matching.js';
import {hostedQuery} from './hosted-query.js';
import {LABEL_MODEL} from '../src/server/ai/models.js';
import {LABEL_VERSION} from '../src/server/config.js';
import {ProviderRetryError} from '../src/server/ai/retry.js';
import {resumeScoreBatches} from '../src/server/matching/score-batches.js';
import {scoreBatchStatus} from '../src/server/data/score-batches.js';
const scope='6a46bae6-f99c-4ae2-a6c2-3fece8e824d9';
const path='generated-artifacts/cp-a-pass-1.json';
async function main(){
 if(!process.argv.includes('--confirm'))throw new Error('Explicit confirmation required');
 const limitArg=process.argv.find(arg=>arg.startsWith('--max-operations='));
 const limit=Number(limitArg?.split('=')[1]??3);
 if(!Number.isInteger(limit)||limit<1||limit>144)throw new Error('Expected max-operations from 1 to 144');
 let operations=0;
 let state:any;
 try{state=JSON.parse(await readFile(path,'utf8'));}catch(e:any){if(e.code!=='ENOENT')throw e;}
 if(state?.finishedAt)throw new Error('Pass already stopped. No automatic new paid pass.');
 if(state?.retryAt&&Date.now()<Date.parse(state.retryAt))throw new Error('Wait for the ten-minute provider retry delay');
 if(state?.failedAt){
   if(!process.argv.includes('--resume')&&!process.argv.includes('--resume-zero-usage'))throw new Error('Pass already stopped. Explicit same-pass resume required.');
   if(process.argv.includes('--resume-zero-usage')){
  const usage=await hostedQuery(`select count(*) n from ai_spend_ledger l
   left join ai_spend_resolutions r on r.reservation_id=l.id
   where l.scope_id='${scope}' and l.created_at>='${new Date(state.startedAt).toISOString()}'
   and (not l.reservation or r.reservation_id is null)`);
  if(Number(usage[0].n))throw new Error('Pass has usage; zero-usage recovery rejected.');
   }
  state.recoveredPreflightError=state.error;delete state.failedAt;delete state.error;
 }
 const s=checked(await db().from('scopes').select('id,labels,organization_id').eq('id',scope).single());
 if(s?.labels?.fixture!=='dream-qa-v1'||s.organization_id!=='536a2929-8fc5-4d58-a0ab-147359fb69f6')throw new Error('Fixture scope mismatch');
  // Fail closed before opening the pass or making paid preparation calls if
  // the durable validation migration has not been deployed.
  await scoreBatchStatus(scope);
 checked(await db().from('scopes').update({matching_paused:true}).eq('id',scope));
 const running=checked(await db().from('scoring_jobs').select('id').eq('scope_id',scope).eq('status','running'));
 if(running?.length)throw new Error('Wait for currently running jobs');
 if(!state){
 if(!process.argv.includes('--new-pass'))throw new Error('Pass checkpoint missing. No automatic new paid pass.');
 const pass=checked(await db().from('qa_paid_passes').insert({scope_id:scope,campaign:'mvp-a-2026-11-17',pass_number:1}).select('*').single());
 state={passId:pass.id,startedAt:pass.started_at,relabeled:0,scored:0};
 await writeFile(path,JSON.stringify(state,null,2));
 }
  const pass=checked(await db().from('qa_paid_passes').select('*').eq('id',state.passId).single());
  if(!pass||pass.scope_id!==scope||pass.campaign!=='mvp-a-2026-11-17'||pass.pass_number!==1||
    Date.parse(pass.started_at)!==Date.parse(state.startedAt))throw new Error('Pass identity mismatch');
  const totals=await hostedQuery(`select
   coalesce(sum(l.cents) filter(where not l.reservation),0) actual,
   coalesce(sum(l.cents) filter(where l.reservation and r.reservation_id is null),0) open,
   coalesce(sum(l.cents) filter(where
     (not l.reservation and l.created_at>='${new Date(pass.started_at).toISOString()}')
     or (l.reservation and r.reservation_id is null)),0) pass_committed
   from ai_spend_ledger l left join ai_spend_resolutions r on r.reservation_id=l.id
   where l.organization_id='536a2929-8fc5-4d58-a0ab-147359fb69f6'`);
  state.budget=totals[0];
  if(Number(totals[0].actual)+Number(totals[0].open)>=300||
    Number(totals[0].pass_committed)>=Number(pass.cap_cents))throw new Error('budget');
  // Only this original pass is reopened. Its original timestamp and every
  // unresolved reservation remain part of the atomic database budget guard.
  checked(await db().from('qa_paid_passes').update({closed_at:null}).eq('id',state.passId));
  delete state.retryAt;
  delete state.deferredAt;
 try{
 const entries=checked(await db().from('entries').select('*,entry_versions!entries_current_version(*)').eq('scope_id',scope).eq('state','active').order('id'))??[];
 if(entries.length!==144)throw new Error('Expected exactly 144 QA entries');
 for(const entry of entries){
  const label=checked(await db().from('entry_labels').select('labeler,label_version').eq('entry_version_id',entry.current_version_id).single());
  if(!label)throw new Error('Expected existing QA labels before same-pass resume');
  if(label.labeler===LABEL_MODEL&&label.label_version===LABEL_VERSION)continue;
   if(operations>=limit){state.deferredAt=new Date().toISOString();return;}
  await relabelEntry(entry);
   operations++;
  state.relabeled++;await writeFile(path,JSON.stringify(state,null,2));
  console.log(`Relabeled ${state.relabeled}/144; copied existing embeddings.`);
 }
  operations+=(await resumeScoreBatches(scope,undefined,limit-operations)).operations;
 const dreams=checked(await db().from('entries').select('current_version_id').eq('scope_id',scope).eq('side','dream').eq('state','active').order('id'))??[];
 for(let i=state.scored;i<dreams.length;i++){
   if(operations>=limit){state.deferredAt=new Date().toISOString();return;}
  await scoreDream(scope,dreams[i].current_version_id,15);
   operations++;
  state.scored=i+1;await writeFile(path,JSON.stringify(state,null,2));
   console.log(`Processed ${state.scored}/72 dream lists; validation retries are separately durable.`);
 }
  const retried=await resumeScoreBatches(scope,undefined,limit-operations);
  operations+=retried.operations;
 await recomputePairs(scope);
  if(retried.remaining){state.deferredAt=new Date().toISOString();return;}
 state.finishedAt=new Date().toISOString();
 }catch(e){
  if(e instanceof ProviderRetryError){
   state.deferredAt=new Date().toISOString();
   state.retryAt=new Date(Date.now()+e.retryAfterMs).toISOString();
  }else state.failedAt=new Date().toISOString();
 state.error=e instanceof Error?e.message:'Unknown failure';
 throw e;
 }finally{
 checked(await db().from('qa_paid_passes').update({closed_at:new Date().toISOString()}).eq('id',state.passId));
  state.scoreBatches=await scoreBatchStatus(scope);
  state.validationSkippedBatches=state.scoreBatches.filter((b:{status:string})=>b.status==='skipped').map((b:{id:string})=>b.id);
 await writeFile(path,JSON.stringify(state,null,2));
 const labels=await hostedQuery(`select e.id,e.side,e.position,p.display_name,v.accepted_text,v.slots,l.*
 from entries e join people p on p.id=e.person_id join entry_versions v on v.id=e.current_version_id
 join entry_labels l on l.entry_version_id=v.id where e.scope_id='${scope}' order by p.display_name,e.side,e.position`);
 await writeFile('generated-artifacts/cp-a-label-audit.json',JSON.stringify(labels,null,2));
  console.log('Same pass authorization closed; checkpoint retained. QA stays paused until the complete semantic audit passes.');
 }
}
async function lockedMain(){
 const lock='generated-artifacts/mvp-a-run.lock';
 // Never remove somebody else's lock, including after an unknown process exit.
 await mkdir(lock);
 try{await main();}finally{await rmdir(lock);}
}
lockedMain().catch(e=>{console.error(e instanceof Error&&/^(budget|Classifier|Expected|Pass|Wait|Fixture)/.test(e.message)?e.message:'QA pass stopped; inspect its checkpoint.');process.exitCode=1;});
