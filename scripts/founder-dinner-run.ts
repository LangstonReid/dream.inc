import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,rmdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {founderDinnerPeople} from './founder-dinner-data.js';
import {db,checked} from '../src/server/data/client.js';
import {saveEntry,completeOnboarding} from '../src/server/data/entries.js';
import {scoreDream} from '../src/server/matching/pipeline.js';
import {resumeScoreBatches} from '../src/server/matching/score-batches.js';
import {scoreBatchStatus} from '../src/server/data/score-batches.js';
import {recomputePairs} from '../src/server/data/matching.js';
import {providerMode} from '../src/server/config.js';
import {hostedQuery} from './hosted-query.js';
import {LABEL_MODEL,OPENAI_EMBEDDING_SPACE} from '../src/server/ai/models.js';

export function founderId(name:string){
 const h=createHash('sha256').update(`founder-dinner-v1:${name}`).digest('hex');
 return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`;
}
export const founderIds={org:founderId('org'),scope:founderId('scope'),event:founderId('event'),pass:founderId('pass-1')};
const checkpoint='generated-artifacts/cp-2-pass-1.json';
const campaign='founder-dinner-cp2-2026-11-18';
export async function founderBudget(){
 return (await hostedQuery(`select
  coalesce(sum(l.cents)filter(where not l.reservation),0) actual,
  coalesce(sum(l.cents)filter(where l.reservation and r.reservation_id is null),0) open,
  coalesce(sum(l.cents)filter(where l.organization_id='${founderIds.org}' and not l.reservation),0) pass_actual,
  coalesce(sum(l.cents)filter(where l.organization_id='${founderIds.org}' and l.reservation and r.reservation_id is null),0) pass_open
  from ai_spend_ledger l left join ai_spend_resolutions r on r.reservation_id=l.id
  where l.organization_id in ('536a2929-8fc5-4d58-a0ab-147359fb69f6','${founderIds.org}')
   or exists(select 1 from scopes s where s.organization_id=l.organization_id and
    (s.labels ? 'fixture' or exists(select 1 from qa_paid_passes p where p.scope_id=s.id)))`))[0];
}
async function seed(){
 const {org,scope,event}=founderIds,owner=founderId(founderDinnerPeople[0].email);
 const old=checked(await db().from('scopes').select('*').eq('id',scope).maybeSingle());
 if(old){
  if(old.organization_id!==org||old.labels?.fixture!=='founder-dinner-v1'||!old.matching_paused)throw Error('Fixture scope collision or unpaused');
  return;
 }
 const ids=founderDinnerPeople.map(p=>founderId(p.email));
 if((checked(await db().from('people').select('id').in('id',ids))??[]).length)throw Error('Fixture identity collision');
 // Identity/event rows only. No fake labels or stub vectors enter this paid fixture.
 checked(await db().from('people').insert(founderDinnerPeople.map(p=>({
  id:founderId(p.email),email:p.email,first_name:p.name,last_name:p.last,display_name:`${p.name} ${p.last}`,
 }))));
 checked(await db().from('organizations').insert({id:org,owner_id:owner,name:'Founder dinner QA',ai_budget_cents:300}));
 checked(await db().from('events').insert({id:event,legacy_id:'founder-dinner-qa-event',organization_id:org,owner_id:owner,
  token:'founder-dinner-qa-internal',name:'Founder dinner QA',presentation:{id:'founder-dinner-qa-event',name:'Founder dinner QA',token:'founder-dinner-qa-internal',active:true}}));
 checked(await db().from('scopes').insert({id:scope,kind:'event',organization_id:org,event_id:event,name:'Founder dinner QA',
  matching_paused:true,labels:{fixture:'founder-dinner-v1'}}));
 checked(await db().from('scope_memberships').insert(ids.map(id=>({scope_id:scope,person_id:id,role:id===owner?'organizer':'attendee'}))));
}
async function run(){
 if(!process.argv.includes('--confirm'))throw Error('Explicit --confirm required');
 if(providerMode()!=='openai')throw Error('OpenAI provider required; do not silently seed stub outputs');
 const limit=Number(process.argv.find(x=>x.startsWith('--max-operations='))?.split('=')[1]??6);
 if(!Number.isInteger(limit)||limit<1||limit>216)throw Error('Invalid operation bound');
 const migrations=await hostedQuery(`select version from supabase_migrations.schema_migrations where version in ('20261118002700','20261118002800','20261118002900')`);
 if(migrations.length!==3)throw Error('Required hosted027/028/029 missing');
 const health=await (await fetch('https://live.dream.inc/api/healthz')).json() as any;
 if(health.matching_revision!=='phase1-mirror-geo-audience-v1-20261118'||health.worker_matching_revision!==health.matching_revision||
   health.provider!=='openai'||health.organizer_digests_enabled!==false)throw Error('Live worker revision/gate mismatch');
 let state:any;
 try{state=JSON.parse(await readFile(checkpoint,'utf8'));}catch(e:any){if(e.code!=='ENOENT')throw e;}
 if(state?.finishedAt||state?.failedAt||state?.inFlight)throw Error('Stopped/uncertain checkpoint. No automatic retry or new pass.');
 if(!state&&!process.argv.includes('--new-pass'))throw Error('Missing checkpoint; explicit --new-pass required');
 const old=checked(await db().from('scopes').select('matching_paused').eq('id','6a46bae6-f99c-4ae2-a6c2-3fece8e824d9').single());
 if(!old?.matching_paused)throw Error('Original QA must remain paused');
 if((await hostedQuery(`select id from scoring_jobs where status='running' and scope_id in
  ('6a46bae6-f99c-4ae2-a6c2-3fece8e824d9','${founderIds.scope}')`)).length)throw Error('Running QA jobs; stop to avoid race');
 await seed();
 await scoreBatchStatus(founderIds.scope);
 if(!state){
  if((checked(await db().from('qa_paid_passes').select('id').eq('scope_id',founderIds.scope))??[]).length)throw Error('Existing pass without checkpoint; do not reset');
  const before=await founderBudget();
  if(Number(before.actual)+Number(before.open)>=300||Number(before.pass_actual)+Number(before.pass_open)!==0)throw Error('Budget or nonempty new scope');
  const pass=checked(await db().from('qa_paid_passes').insert({id:founderIds.pass,scope_id:founderIds.scope,campaign,pass_number:1,cap_cents:50,closed_at:new Date().toISOString()}).select('*').single());
  state={passId:pass.id,startedAt:pass.started_at,baseline:before,prepared:0,scored:0};
  await writeFile(checkpoint,JSON.stringify(state,null,2));
 }
 const pass=checked(await db().from('qa_paid_passes').select('*').eq('id',state.passId).single());
 if(pass.id!==founderIds.pass||pass.scope_id!==founderIds.scope||pass.campaign!==campaign||pass.cap_cents!==50||
  Date.parse(pass.started_at)!==Date.parse(state.startedAt))throw Error('Pass identity mismatch');
 const scope=checked(await db().from('scopes').select('matching_paused').eq('id',founderIds.scope).single());
 if(!scope?.matching_paused)throw Error('Founder scope must stay paused');
 // Bulk read immutable cached preparation once per bounded invocation. The
 // scope is paused and our local lock excludes another operator invocation.
 const saved=checked(await db().from('entries').select('id,current_version_id,person_id,side,position,entry_versions!entries_current_version(accepted_text)')
  .eq('scope_id',founderIds.scope))??[];
 const versionIds=saved.map(e=>e.current_version_id);
 const labels=versionIds.length?checked(await db().from('entry_labels').select('entry_version_id,labeler').in('entry_version_id',versionIds))??[]:[];
 const embeddings=versionIds.length?checked(await db().from('entry_embeddings').select('entry_version_id,kind,embedding_space').in('entry_version_id',versionIds))??[]:[];
 const memberships=checked(await db().from('scope_memberships').select('person_id,onboarding_completed_at').eq('scope_id',founderIds.scope))??[];
 checked(await db().from('qa_paid_passes').update({closed_at:null}).eq('id',state.passId));
 let operations=0;
 const save=()=>writeFile(checkpoint,JSON.stringify(state,null,2));
 try{
  for(const person of founderDinnerPeople){
   const personId=founderId(person.email);
   for(const entry of person.entries){
    const existing=saved.find(e=>e.person_id===personId&&e.side===entry.side&&e.position===entry.position);
    if(existing){
     if((existing.entry_versions as any)?.accepted_text!==entry.text)throw Error('Saved fixture text mismatch');
     const label=labels.find(l=>l.entry_version_id===existing.current_version_id);
     const vectors=embeddings.filter(e=>e.entry_version_id===existing.current_version_id);
     if(label?.labeler!==LABEL_MODEL||vectors?.length!==2||vectors.some(v=>v.embedding_space!==OPENAI_EMBEDDING_SPACE))throw Error('Saved preparation incomplete; no automatic paid repeat');
     continue;
    }
    if(operations>=limit)return;
    state.inFlight={kind:'prepare',person:personId,side:entry.side,position:entry.position};await save();
    await saveEntry(personId,founderIds.scope,entry.side,entry.position,{
     what:{value:entry.text,source:'typed'},who:{value:entry.who,source:'typed'},
     self:{value:entry.self,source:'typed'},proof:{value:entry.proof,source:'typed'},
    },'legacy',entry.text,entry.text,entry.category);
    delete state.inFlight;state.prepared++;operations++;await save();
    console.log(`Prepared ${state.prepared}/144`);
   }
   if(!memberships.find(m=>m.person_id===personId)?.onboarding_completed_at)await completeOnboarding(personId,founderIds.scope);
  }
  operations+=(await resumeScoreBatches(founderIds.scope,undefined,limit-operations)).operations;
  const dreams=checked(await db().from('entries').select('id,current_version_id').eq('scope_id',founderIds.scope).eq('side','dream').eq('state','active').order('id'))??[];
  if(dreams.length!==72)throw Error('Expected72 Dreams');
  for(let i=state.scored;i<dreams.length;i++){
   if(operations>=limit)return;
   state.inFlight={kind:'score',version:dreams[i].current_version_id};await save();
   await scoreDream(founderIds.scope,dreams[i].current_version_id);
   delete state.inFlight;state.scored=i+1;operations++;await save();console.log(`Processed ${state.scored}/72`);
  }
  const retries=await resumeScoreBatches(founderIds.scope,undefined,limit-operations);
  await recomputePairs(founderIds.scope);
  if(!retries.remaining)state.finishedAt=new Date().toISOString();
 }catch(error){
  state.failedAt=new Date().toISOString();state.error=error instanceof Error?error.message:'Unknown error';
  throw error;
 }finally{
  checked(await db().from('qa_paid_passes').update({closed_at:new Date().toISOString()}).eq('id',state.passId));
  state.budget=await founderBudget();state.scoreBatches=await scoreBatchStatus(founderIds.scope);await save();
  console.log(JSON.stringify({prepared:state.prepared,scored:state.scored,budget:state.budget,finished:!!state.finishedAt,error:state.error}));
 }
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const lock='generated-artifacts/founder-dinner-run.lock';
 (async()=>{await mkdir(lock);try{await run();}finally{await rmdir(lock);}})().catch(e=>{
  console.error(e instanceof Error?e.message:'Founder dinner pass stopped');process.exitCode=1;
 });
}
