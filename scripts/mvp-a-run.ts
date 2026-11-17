import {writeFile,readFile} from 'node:fs/promises';
import {db,checked} from '../src/server/data/client.js';
import {relabelEntry} from '../src/server/data/relabel.js';
import {scoreDream} from '../src/server/matching/pipeline.js';
import {recomputePairs} from '../src/server/data/matching.js';
import {hostedQuery} from './hosted-query.js';
import {LABEL_MODEL} from '../src/server/ai/models.js';
import {LABEL_VERSION} from '../src/server/config.js';
const scope='6a46bae6-f99c-4ae2-a6c2-3fece8e824d9';
const path='generated-artifacts/cp-a-pass-1.json';
async function main(){
 if(!process.argv.includes('--confirm'))throw new Error('Explicit confirmation required');
 let state:any;
 try{state=JSON.parse(await readFile(path,'utf8'));}catch(e:any){if(e.code!=='ENOENT')throw e;}
 if(state?.finishedAt)throw new Error('Pass already stopped. No automatic new paid pass.');
 if(state?.failedAt){
  if(!process.argv.includes('--resume-zero-usage'))throw new Error('Pass already stopped. No automatic new paid pass.');
  const usage=await hostedQuery(`select count(*) n from ai_spend_ledger l
   left join ai_spend_resolutions r on r.reservation_id=l.id
   where l.scope_id='${scope}' and l.created_at>='${new Date(state.startedAt).toISOString()}'
   and (not l.reservation or r.reservation_id is null)`);
  if(Number(usage[0].n))throw new Error('Pass has usage; zero-usage recovery rejected.');
  checked(await db().from('qa_paid_passes').update({closed_at:null}).eq('id',state.passId));
  state.recoveredPreflightError=state.error;delete state.failedAt;delete state.error;
 }
 const s=checked(await db().from('scopes').select('id,labels,organization_id').eq('id',scope).single());
 if(s?.labels?.fixture!=='dream-qa-v1'||s.organization_id!=='536a2929-8fc5-4d58-a0ab-147359fb69f6')throw new Error('Fixture scope mismatch');
 checked(await db().from('scopes').update({matching_paused:true}).eq('id',scope));
 const running=checked(await db().from('scoring_jobs').select('id').eq('scope_id',scope).eq('status','running'));
 if(running?.length)throw new Error('Wait for currently running jobs');
 if(!state){
 const pass=checked(await db().from('qa_paid_passes').insert({scope_id:scope,campaign:'mvp-a-2026-11-17',pass_number:1}).select('*').single());
 state={passId:pass.id,startedAt:pass.started_at,relabeled:0,scored:0};
 await writeFile(path,JSON.stringify(state,null,2));
 }
 try{
 const entries=checked(await db().from('entries').select('*,entry_versions!entries_current_version(*)').eq('scope_id',scope).eq('state','active').order('id'))??[];
 if(entries.length!==144)throw new Error('Expected exactly 144 QA entries');
 for(const entry of entries){
  const label=checked(await db().from('entry_labels').select('labeler,label_version').eq('entry_version_id',entry.current_version_id).single());
  if(label.labeler===LABEL_MODEL&&label.label_version===LABEL_VERSION)continue;
  await relabelEntry(entry);
  state.relabeled++;await writeFile(path,JSON.stringify(state,null,2));
  console.log(`Relabeled ${state.relabeled}/144; copied existing embeddings.`);
 }
 const dreams=checked(await db().from('entries').select('current_version_id').eq('scope_id',scope).eq('side','dream').eq('state','active').order('id'))??[];
 for(let i=state.scored;i<dreams.length;i++){
  await scoreDream(scope,dreams[i].current_version_id,15);
  state.scored=i+1;await writeFile(path,JSON.stringify(state,null,2));
  console.log(`Scored ${state.scored}/72 dream lists.`);
 }
 await recomputePairs(scope);
 state.finishedAt=new Date().toISOString();
 }catch(e){
 state.failedAt=new Date().toISOString();
 state.error=e instanceof Error?e.message:'Unknown failure';
 throw e;
 }finally{
 checked(await db().from('qa_paid_passes').update({closed_at:new Date().toISOString()}).eq('id',state.passId));
 await writeFile(path,JSON.stringify(state,null,2));
 const labels=await hostedQuery(`select e.id,e.side,e.position,p.display_name,v.accepted_text,v.slots,l.*
 from entries e join people p on p.id=e.person_id join entry_versions v on v.id=e.current_version_id
 join entry_labels l on l.entry_version_id=v.id where e.scope_id='${scope}' order by p.display_name,e.side,e.position`);
 await writeFile('generated-artifacts/cp-a-label-audit.json',JSON.stringify(labels,null,2));
 console.log('Pass closed. QA stays paused until the complete semantic audit passes.');
 }
}
main().catch(e=>{console.error(e instanceof Error&&/^(budget|Classifier|Expected|Pass|Wait|Fixture)/.test(e.message)?e.message:'QA pass stopped; inspect its checkpoint.');process.exitCode=1;});
