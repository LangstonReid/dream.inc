// Prepared bounded runner. Do not execute paid modes before the free
// checkpoint is reported, owner Publish and explicit stage authorization.
import {readFile,writeFile,mkdir,rmdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {hostedQuery} from './hosted-query.js';
import {founderIds,founderId} from './founder-dinner-run.js';
const scope=founderIds.scope;
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
async function main(){
 if(!process.argv.includes('--confirm')||!process.argv.includes('--owner-approved-after-free-report'))
  throw Error('Paid execution disabled. First report the free checkpoint and obtain explicit owner stage approval.');
 const stage=process.argv.find(a=>a.startsWith('--stage='))?.split('=')[1];
 if(stage!=='label12'&&stage!=='score_new')throw Error('Expected stage=label12 or score_new');
 const limit=Number(process.argv.find(a=>a.startsWith('--max-operations='))?.split('=')[1]??2);
 if(!Number.isInteger(limit)||limit<1||limit>3)throw Error('Bound max-operations from1 to3');
 const free=JSON.parse(await readFile('generated-artifacts/cp-2-free-report.json','utf8'));
 const plan=JSON.parse(await readFile('generated-artifacts/cp-2-corrective-targets.json','utf8'));
 const original=JSON.parse(await readFile('generated-artifacts/cp-2-report.json','utf8'));
 const approved=original.label_audit.per_entry.filter((r:any)=>r.side==='dream'&&r.actual.category==='feedback'&&
  r.actual.modality==='conversation'&&r.expected.modality==='work'&&r.findings.some((f:any)=>f.field==='modality'&&f.severity==='blocking'));
 if(free.after.thresholds['50']<30||plan.scope!==scope||plan.targets.length!==12||approved.length!==12||
  plan.targets.some((r:any)=>!approved.some((a:any)=>a.id===r.id&&a.version===r.current_version_id&&a.text===r.accepted_text)))
  throw Error('Reviewed target/free checkpoint provenance mismatch');
 const health=await(await fetch('https://live.dream.inc/api/healthz')).json() as any;
 if(health.matching_revision!=='score-total-k30-v1-20261118'||health.worker_matching_revision!==health.matching_revision||
  health.provider!=='openai'||health.organizer_digests_enabled!==false)throw Error('Owner Publish/new worker revision required');
 const {db,checked,rpc}=await import('../src/server/data/client.js');
 const {providerMode}=await import('../src/server/config.js');
 if(providerMode()!=='openai')throw Error('Expected explicitly configured OpenAI provider');
 const scopes=checked(await db().from('scopes').select('id,matching_paused').in('id',[scope,'6a46bae6-f99c-4ae2-a6c2-3fece8e824d9']));
 if(scopes?.length!==2||scopes.some(s=>!s.matching_paused))throw Error('Both QA scopes must remain paused');
 if((checked(await db().from('scoring_jobs').select('id').in('scope_id',scopes.map(s=>s.id)).eq('status','running'))??[]).length)throw Error('Running QA jobs');
 if((checked(await db().from('qa_paid_passes').select('id').eq('scope_id',scope).is('closed_at',null))??[]).length)throw Error('Original pass must stay closed');
 if(stage==='score_new'){
  const labels=JSON.parse(await readFile('generated-artifacts/cp-2-corrective-label12.json','utf8'));
  if(!labels.finishedAt||Object.keys(labels.done).length!==12)throw Error('Finish the exact12 relabels before new-tuple scoring');
 }
 const path=`generated-artifacts/cp-2-corrective-${stage}.json`,authorizationId=founderId(`corrective-${stage}`),cap=stage==='label12'?5:25;
 let state:any;try{state=JSON.parse(await readFile(path,'utf8'));}catch(e:any){if(e.code!=='ENOENT')throw e;}
 if(process.argv.includes('--resume-budget-rejection')){
  if(stage!=='label12'||state?.error!=='budget: independent corrective cap'||!state.failedAt||
   !state.inFlight?.oldVersion||state.inFlight.newVersion||Object.keys(state.done).length!==9)
   throw Error('Only the reviewed ninth-label budget rejection can be resumed');
  const current=checked(await db().from('entries').select('current_version_id').eq('id',state.inFlight.entry).eq('scope_id',scope).single());
  if(current?.current_version_id!==state.inFlight.oldVersion)throw Error('Rejected target changed; do not resume');
  const later=await hostedQuery(`select l.id from qa_corrective_reservations q join ai_spend_ledger l on l.id=q.reservation_id
   where q.authorization_id='${founderId('corrective-label12')}' and l.created_at>=${"'"+new Date(state.failedAt).toISOString()+"'"}::timestamptz`);
  if(later.length)throw Error('Spending after rejection requires manual reconciliation');
  state.recoveries=[...(state.recoveries??[]),{at:new Date().toISOString(),rejectedAt:state.failedAt,
   priorCommitted:state.committed,labelMaxOutput:4096}];
  delete state.inFlight;delete state.failedAt;delete state.error;
 }
 if(state?.inFlight||state?.failedAt||state?.finishedAt)throw Error('Stopped, uncertain or completed checkpoint; no automatic paid repeat');
 let permit=checked(await db().from('qa_corrective_authorizations').select('*').eq('id',authorizationId).maybeSingle());
 if(!permit)permit=checked(await db().from('qa_corrective_authorizations').insert({id:authorizationId,scope_id:scope,stage,cap_cents:cap}).select('*').single());
 if(!permit||permit.scope_id!==scope||permit.stage!==stage||Number(permit.cap_cents)!==cap)throw Error('Stage identity mismatch');
 if(!state){
  if(permit.started_at||Number(await rpc('corrective_committed',{p_id:authorizationId})))throw Error('Existing stage without checkpoint; do not reset');
  state={authorizationId,stage,cap,targetsHash:digest(plan.targets),done:{}};
 }else if(state.authorizationId!==authorizationId||state.targetsHash!==digest(plan.targets))throw Error('Checkpoint identity mismatch');
 const save=()=>writeFile(path,JSON.stringify(state,null,2));await save();
 checked(await db().from('qa_corrective_authorizations').update({started_at:permit.started_at??new Date().toISOString(),closed_at:null}).eq('id',authorizationId));
 let operations=0;
 try{
  if(stage==='label12'){
   const {relabelEntry}=await import('../src/server/data/relabel.js');
   const {OpenAIProvider}=await import('../src/server/ai/openai.js');
   const recoveryProvider=state.recoveries?.length?new OpenAIProvider(scope,undefined,{labelMaxOutput:4096}):undefined;
   for(const target of plan.targets){
    const e=checked(await db().from('entries').select('*,entry_versions!entries_current_version(*)').eq('id',target.id).eq('scope_id',scope).single());
    if(state.done[target.id]){
     if(e.current_version_id!==state.done[target.id].version)throw Error('Completed target changed');
     continue;
    }
    if(operations>=limit)return;
    if(e.current_version_id!==target.current_version_id||e.entry_versions.accepted_text!==target.accepted_text||e.side!=='dream')throw Error('Target changed; no paid call');
    const oldScores=checked(await db().from('match_scores').select('*').eq('scope_id',scope).eq('dream_version_id',e.current_version_id).eq('status','current').not('llm_score','is',null))??[];
    state.inFlight={entry:target.id,oldVersion:e.current_version_id};await save();
    const version=await relabelEntry(e,recoveryProvider);
    state.inFlight.newVersion=version;await save();
    if(!/^[0-9a-f-]{36}$/.test(version))throw Error('Invalid resulting version');
    const vectors=await hostedQuery(`select kind,embedding_space space,
     encode(extensions.digest(convert_to(embedding::text,'UTF8'),'sha256'),'hex') sha256
     from entry_embeddings where entry_version_id='${version}' order by kind`);
    const vectorProof=(a:any[])=>a.map(b=>[b.kind,b.space,b.sha256]);
    if(digest(vectorProof(vectors))!==digest(vectorProof(target.embeddings)))throw Error('Embedding preservation check failed');
    const eligible=oldScores.length?(checked(await db().from('entries').select('current_version_id')
     .eq('scope_id',scope).eq('state','active').in('current_version_id',oldScores.map(s=>s.give_version_id)))??[]):[];
    const valid=new Set(eligible.map(e=>e.current_version_id));
    // Same accepted text, slots and embeddings: retain paid judgments by
    // cloning cache references, not paying to score the old tuples again.
    const copies=oldScores.filter(s=>valid.has(s.give_version_id)).map(s=>({
     scope_id:scope,dream_version_id:version,give_version_id:s.give_version_id,prescore:s.prescore,
     prescore_parts:{...s.prescore_parts,reused_from_score_id:s.id},llm_score:s.llm_score,
     provider_total:s.provider_total,dims:s.dims,reason:s.reason,scorer_version:s.scorer_version,
    }));
    if(copies.length)checked(await db().from('match_scores').upsert(copies,{onConflict:'dream_version_id,give_version_id,scorer_version',ignoreDuplicates:true}));
    const label=checked(await db().from('entry_labels').select('modality').eq('entry_version_id',version).single());
    if(!label)throw Error('Resulting labels missing; preserve checkpoint and stop');
    state.done[target.id]={version,modality:label.modality,cached_tuples_reused:copies.length};
    delete state.inFlight;operations++;await save();
   }
  }else{
   const {scoreDream}=await import('../src/server/matching/pipeline.js');
   const {resumeScoreBatches}=await import('../src/server/matching/score-batches.js');
   const retry=await resumeScoreBatches(scope,undefined,limit);operations+=retry.operations;
   const dreams=checked(await db().from('entries').select('id,current_version_id').eq('scope_id',scope).eq('side','dream').eq('state','active')
    .in('id',plan.targets.map((t:any)=>t.id)).order('id'))??[];
   if(dreams.length!==12)throw Error('Expected only the exact12 reviewed Dreams');
   const completedLabels=JSON.parse(await readFile('generated-artifacts/cp-2-corrective-label12.json','utf8'));
   if(dreams.some(d=>completedLabels.done[d.id]?.version!==d.current_version_id))throw Error('Relabeled target version changed');
   for(const dream of dreams){
    if(state.done[dream.id]){
     if(state.done[dream.id]!==dream.current_version_id)throw Error('Processed Dream changed');
     continue;
    }
    if(operations>=limit)return;
    state.inFlight={entry:dream.id,version:dream.current_version_id};await save();
    await scoreDream(scope,dream.current_version_id);
    state.done[dream.id]=dream.current_version_id;delete state.inFlight;operations++;await save();
   }
   if((await resumeScoreBatches(scope,undefined,limit-operations)).remaining)return;
  }
  const {recomputePairs}=await import('../src/server/data/matching.js');await recomputePairs(scope);
  state.finishedAt=new Date().toISOString();
 }catch(e){
  state.failedAt=new Date().toISOString();state.error=e instanceof Error?e.message:'Unknown failure';throw e;
 }finally{
  checked(await db().from('qa_corrective_authorizations').update({closed_at:new Date().toISOString()}).eq('id',authorizationId));
  state.committed=await rpc('corrective_committed',{p_id:authorizationId});await save();
  console.log(JSON.stringify({stage,done:Object.keys(state.done).length,cap,committed:state.committed,finished:!!state.finishedAt,error:state.error}));
 }
}
const lock='generated-artifacts/founder-dinner-corrective.lock';
(async()=>{
 // Refuse unapproved invocations without creating even a local execution lock.
 if(!process.argv.includes('--owner-approved-after-free-report'))return main();
 await mkdir(lock);try{await main();}finally{await rmdir(lock);}
})().catch(e=>{console.error(e instanceof Error?e.message:'Corrective runner stopped');process.exitCode=1;});
