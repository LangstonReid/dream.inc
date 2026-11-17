import {randomUUID,createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {db,checked,rpc} from '../src/server/data/client.js';
import {LABEL_VERSION,providerMode} from '../src/server/config.js';
import {providerForScope} from '../src/server/ai/index.js';
import {counterpart,emptyLabels,proofStrength} from '../src/server/labeling/normalize.js';
import {processJob} from '../src/server/matching/pipeline.js';
import {finishJob,type Job} from '../src/server/data/jobs.js';
import {qaPeople} from './qa-data.js';
import {hostedQuery} from './hosted-query.js';
import {setTimeout} from 'node:timers/promises';
import {explicitModality} from '../src/server/labeling/classifier.js';
import {LABEL_MODEL} from '../src/server/ai/models.js';

const scope='6a46bae6-f99c-4ae2-a6c2-3fece8e824d9',org='536a2929-8fc5-4d58-a0ab-147359fb69f6';
const statePath='generated-artifacts/qa-classifier-pass.json';
const spendSql=`select kind,sum(cents)::float8 actual_cents from ai_spend_ledger
 where organization_id='${org}' and not reservation group by kind`;
async function main(){
 if(!process.argv.includes('--confirm')||providerMode()!=='openai')throw new Error('Use --confirm with the authorized OpenAI provider');
 const preflight=(await hostedQuery(`select
  (select count(*) from scopes where id='${scope}' and organization_id='${org}' and labels->>'fixture'='dream-qa-v1') scopes,
  (select count(*) from people p join scope_memberships m on m.person_id=p.id where m.scope_id='${scope}' and p.email like '%@qa.dream.inc' and p.auth_user_id is null) fictional_people,
  (select count(*) from scope_memberships m where m.person_id in(select person_id from scope_memberships where scope_id='${scope}') and m.scope_id<>'${scope}') outside_memberships,
  (select count(*) from matches where scope_id='${scope}') accepted_matches`))[0];
 if(Number(preflight.scopes)!==1||Number(preflight.fictional_people)!==24||
  Number(preflight.outside_memberships)!==0||Number(preflight.accepted_matches)!==0)throw new Error('Fixture isolation preflight failed');
 const all=qaPeople.flatMap(p=>p.entries);
 if(all.length!==144||new Set(all.map(e=>e.text)).size!==144)throw new Error('QA text must be unique');
  let state:any;
  try{state=JSON.parse(await readFile(statePath,'utf8'));}catch(error:any){if(error.code!=='ENOENT')throw error;}
  if(state?.completedAt&&(!process.argv.includes('--refine')||LABEL_VERSION<=(state.labelVersion??2)))
   throw new Error('This pass is already complete; do not accidentally repeat paid work');
 checked(await db().from('scopes').update({matching_paused:true}).eq('id',scope));
 const quietDeadline=Date.now()+10*60_000;
 for(;;){
  const running=checked(await db().from('scoring_jobs').select('id').eq('scope_id',scope).eq('status','running'))??[];
  if(!running.length)break;
  if(Date.now()>quietDeadline)throw new Error('Existing QA worker did not become quiet; QA remains paused');
  await setTimeout(5000);
 }
 if(state?.completedAt){
  state.previousStages??=[];
  state.previousStages.push({completedAt:state.completedAt,labelVersion:state.labelVersion??2,
   relabeled:state.relabeled,scoringJobIds:state.scoringJobIds});
  delete state.completedAt;state.relabeled=0;state.labelVersion=LABEL_VERSION;
  state.refinementStartedAt=new Date().toISOString();
  await writeFile(statePath,JSON.stringify(state,null,2));
 }
 if(!state){state={passId:randomUUID(),labelVersion:LABEL_VERSION,startedAt:new Date().toISOString(),baseline:await hostedQuery(spendSql),reseeded:0,relabeled:0};
  await writeFile(statePath,JSON.stringify(state,null,2));}
 console.log(JSON.stringify({passId:state.passId,baseline:state.baseline,scope,mode:'QA-only; scorer unchanged'}));
 const members=checked(await db().from('people').select('id,email').in('email',qaPeople.map(p=>p.email)))??[];
 const provider=providerForScope(scope);
 // Discard obsolete queued QA work only; immutable scores, versions and
 // financial history are retained. No accepted/skipped pair action is called.
 checked(await db().from('scoring_jobs').delete().eq('scope_id',scope).eq('status','queued'));
 for(const person of qaPeople){
  const member=members.find(p=>p.email===person.email);if(!member)throw new Error('Missing fixture identity');
  for(const fixture of person.entries){
   const current=checked(await db().from('entries').select('*,entry_versions!entries_current_version(*)')
    .eq('scope_id',scope).eq('person_id',member.id).eq('side',fixture.side).eq('position',fixture.position).single());
   if(!current)throw new Error('Missing fixture entry');
   const old=current.entry_versions as any;
   if(old.accepted_text===fixture.text)continue;
   const slots={
    what:{value:fixture.text,source:'typed' as const},who:{value:fixture.who,source:'typed' as const},
    self:{value:fixture.self,source:'typed' as const},proof:{value:fixture.proof,source:'typed' as const},
   };
   const vectors=await provider.embed([fixture.text,counterpart(fixture.side,slots)]);
   const labels={...emptyLabels(),category:fixture.category,category_source:'user',
    proof_strength:fixture.side==='dream'?null:proofStrength(fixture.proof),labeler:'pending-relabel',
    matching_fingerprint:createHash('sha256').update(fixture.text).digest('hex')};
   await rpc('save_entry',{p_person:member.id,p_scope:scope,p_side:fixture.side,p_position:fixture.position,
    p_slots:slots,p_template:'legacy',p_raw:fixture.text,p_text:fixture.text,p_labels:labels,
    p_full:JSON.stringify(vectors[0]),p_counterpart:JSON.stringify(vectors[1]),p_space:provider.embeddingSpace});
   state.reseeded++;await writeFile(statePath,JSON.stringify(state,null,2));
   console.log(`Re-seeded changed text ${state.reseeded}/144 with fresh embeddings.`);
  }
 }
 checked(await db().from('scoring_jobs').delete().eq('scope_id',scope).eq('status','queued'));
 const entries=checked(await db().from('entries').select('id,current_version_id').eq('scope_id',scope).neq('state','deleted'))??[];
 for(const entry of entries){
  const label=checked(await db().from('entry_labels').select('label_version,labeler').eq('entry_version_id',entry.current_version_id).single());
  if(label?.label_version===LABEL_VERSION&&label.labeler!=='pending-relabel')continue;
  for(let recovery=0;recovery<3;recovery++){
  await rpc('enqueue_scoring',{p_kind:'relabel_entry',p_entry:entry.id,p_scope:scope,p_reason:`QA classifier pass ${state.passId}`,p_delay:0});
  const queued=checked(await db().from('scoring_jobs').select('*').eq('scope_id',scope).eq('entry_id',entry.id).eq('kind','relabel_entry').eq('status','queued').single());
  if(!queued)throw new Error('Missing relabel job');
  const token=randomUUID();
  const claimed=checked(await db().from('scoring_jobs').update({status:'running',attempts:queued.attempts+1,locked_at:new Date().toISOString(),lease_token:token})
   .eq('id',queued.id).eq('status','queued').select('*').single()) as Job|null;
  if(!claimed)throw new Error('Relabel job already claimed');
  try{await processJob(claimed);await finishJob(claimed);}
  catch(error){
   await finishJob(claimed,error instanceof Error&&error.message==='budget'?'budget':'processing');
   const text=error instanceof Error?error.message:'processing';
   const issues=(error as any)?.issues;
   state.failures??=[];state.failures.push({at:new Date().toISOString(),completed:state.relabeled,
    category:error instanceof Error?error.name:'Unknown',
    ...(Array.isArray(issues)?{issues:issues.map((i:any)=>({path:i.path,code:i.code}))}:{}),
    error:/^(Classifier |Dream proof_strength|Provider request |budget)/.test(text)?text:'classification or persistence validation failed'});
   await writeFile(statePath,JSON.stringify(state,null,2));
   if(recovery<2&&/^Provider request (timed out|failed \((429|5\d\d)\))/.test(text)){
    console.log('Transient provider failure; retrying this relabel job within the existing budget.');
    await setTimeout(1000*(recovery+1));continue;
   }
   throw error;
  }
  break;
  }
  state.relabeled++;await writeFile(statePath,JSON.stringify(state,null,2));
  console.log(`Relabeled ${state.relabeled}/144; reused both embeddings.`);
 }
 const verified=(await hostedQuery(`select count(*)::int n,
  count(distinct v.accepted_text)::int unique_texts,
   count(*) filter(where l.label_version=${LABEL_VERSION} and l.labeler='${LABEL_MODEL}')::int labels,
  count(*) filter(where e.side='dream' and l.proof_strength is not null)::int invalid_dream_proof
  from entries e join entry_versions v on v.id=e.current_version_id join entry_labels l on l.entry_version_id=v.id
  where e.scope_id='${scope}' and e.state<>'deleted'`))[0];
 if(verified.n!==144||verified.unique_texts!==144||verified.labels!==144||verified.invalid_dream_proof!==0)throw new Error('QA relabel verification failed; QA remains paused');
  const contracts=await hostedQuery(`select e.side,v.slots,l.modality,l.provider_tags,l.who_for_tags,l.who_tags,l.self_tags,l.flags
   from entries e join entry_versions v on v.id=e.current_version_id join entry_labels l on l.entry_version_id=v.id
   where e.scope_id='${scope}' and e.state<>'deleted'`);
  for(const row of contracts){
   const input={side:row.side,slots:row.slots,chips:{},taxonomy:[]} as any;
   const expected=explicitModality(input);
   if(expected&&row.modality!==expected)throw new Error('QA explicit modality verification failed; QA remains paused');
   const irrelevant=row.side==='dream'?['provider_tags','who_for_tags']:['who_tags','self_tags'];
   if(irrelevant.some(k=>row[k].length))throw new Error('QA person-field verification failed; QA remains paused');
   for(const key of row.side==='dream'?['who_tags','self_tags']:['provider_tags','who_for_tags']){
    if(!row[key].length&&!row.flags.some((f:string)=>f.startsWith(`no_signal:${key}:`)||f.startsWith(`raw_tag:${key}:`)))
     throw new Error('QA applicable person field lost its signal; QA remains paused');
   }
  }
 checked(await db().from('scoring_jobs').delete().eq('scope_id',scope).eq('status','queued'));
 // One job for each Dream covers every directed candidate list. Queuing every
 // Give too would repeatedly scan the same lists without changing the scorer.
 const dreams=checked(await db().from('entries').select('id').eq('scope_id',scope).eq('side','dream').eq('state','active'))??[];
 state.scoringJobIds=[];
 for(const entry of dreams){
  await rpc('enqueue_scoring',{p_kind:'score_entry',p_entry:entry.id,p_scope:scope,p_reason:`QA rescore pass ${state.passId}`,p_delay:0});
 }
 const scoring=checked(await db().from('scoring_jobs').select('id').eq('scope_id',scope).eq('status','queued'))??[];
 state.scoringJobIds=scoring.map(j=>j.id);state.afterRelabel=await hostedQuery(spendSql);
 await writeFile(statePath,JSON.stringify(state,null,2));
 checked(await db().from('scopes').update({matching_paused:false}).eq('id',scope));
 state.completedAt=new Date().toISOString();await writeFile(statePath,JSON.stringify(state,null,2));
 console.log(JSON.stringify({completed:true,verified,scoringJobs:state.scoringJobIds.length,spend:state.afterRelabel}));
}
main().catch(error=>{
 const message=error instanceof Error?error.message:'Unknown error';
  console.error(/^(Classifier |Dream proof_strength|Provider request |budget|Existing QA worker|Fixture isolation|QA |This pass|Use --confirm|Missing )/.test(message)
  ?message:'QA revision stopped safely; inspect state and job errors before resuming. QA remains paused.');
 process.exitCode=1;
});
