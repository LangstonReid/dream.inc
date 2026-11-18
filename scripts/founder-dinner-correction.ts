// Free checkpoint and bounded paid-run manifest preparation ONLY.
// No provider import, authorization opening, relabel, embedding or scoring call.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {hostedQuery} from './hosted-query.js';
import {founderIds,founderBudget} from './founder-dinner-run.js';
const keys=['direct','indirect','velocity','context','actionability'];
const sha=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const scope=founderIds.scope;
async function capture(){
 const rows=await hostedQuery(`select s.id,s.scope_id,s.status,s.llm_score,s.dims,s.reason,
  to_jsonb(s)->'provider_total' provider_total,d.person_id dp,g.person_id gp,g.side counterpart_side,
  dp.display_name dream_name,gp.display_name counterpart_name,
  dv.accepted_text dream_text,gv.accepted_text counterpart_text,
  (d.current_version_id=dv.id and g.current_version_id=gv.id and d.state='active' and g.state='active'
   and (gl.capacity_n is null or g.capacity_used<gl.capacity_n)) active_current
  from match_scores s join entry_versions dv on dv.id=s.dream_version_id join entries d on d.id=dv.entry_id
  join entry_versions gv on gv.id=s.give_version_id join entries g on g.id=gv.entry_id
  join people dp on dp.id=d.person_id join people gp on gp.id=g.person_id
  left join entry_labels gl on gl.entry_version_id=gv.id order by s.id`);
 const [safety]=await hostedQuery(`select
  (select count(*) from entry_versions) versions,(select count(*) from entry_labels) labels,
  (select count(*) from entry_embeddings) embeddings,
  (select closed_at is not null from qa_paid_passes where id='${founderIds.pass}') old_pass_closed,
  (select bool_and(matching_paused) from scopes where id in ('${scope}','6a46bae6-f99c-4ae2-a6c2-3fece8e824d9')) qa_paused,
  (select count(*) from scoring_jobs where status='running' and scope_id in ('${scope}','6a46bae6-f99c-4ae2-a6c2-3fece8e824d9')) running`);
 return {captured_at:new Date().toISOString(),rows,safety,budget:await founderBudget()};
}
function metrics(rows:any[]){
 const eligible=rows.filter(r=>r.status==='current'&&r.active_current&&r.llm_score!==null);
 const gives=eligible.filter(r=>r.counterpart_side==='give'),mirrors=eligible.filter(r=>r.counterpart_side==='dream');
 const map=new Map<string,any>();
 for(const r of gives){
  const [a,b]=[r.dp,r.gp].sort(),key=`${a}:${b}`,p=map.get(key)??{a,b,ab:null,ba:null};
  const side=r.dp===a?'ab':'ba';if(!p[side]||r.llm_score>p[side].llm_score)p[side]=r;map.set(key,p);
 }
 const pairs=[...map.values()].map(p=>({...p,reciprocal:(p.ab?.llm_score??0)>=50&&(p.ba?.llm_score??0)>=50,
  headline:Math.max(p.ab?.llm_score??0,p.ba?.llm_score??0)+
   ((p.ab?.llm_score??0)>=50&&(p.ba?.llm_score??0)>=50?8:0)})).sort((a,b)=>b.headline-a.headline||a.a.localeCompare(b.a));
 return {scored:gives.length,mirrors:mirrors.length,pairs:pairs.length,
  thresholds:Object.fromEntries([50,60,75].map(b=>[b,pairs.filter(p=>p.headline>=b).length])),
  directed:Object.fromEntries([50,60,75].map(b=>[b,gives.filter(p=>p.llm_score>=b).length])),
  reciprocal:pairs.filter(p=>p.reciprocal).length,top10:pairs.slice(0,10)};
}
async function prepareTargets(){
 const report=JSON.parse(await readFile('generated-artifacts/cp-2-report.json','utf8'));
 const targets=report.label_audit.per_entry.filter((r:any)=>r.side==='dream'&&r.actual.category==='feedback'&&
  r.actual.modality==='conversation'&&r.expected.modality==='work'&&r.findings.some((f:any)=>f.severity==='blocking'&&f.field==='modality'));
 if(targets.length!==12||new Set(targets.map((r:any)=>r.id)).size!==12)throw Error('Expected exact12 reviewed targets');
 for(const r of targets)if(!/^[0-9a-f-]{36}$/.test(r.id))throw Error('Invalid reviewed ID');
 const rows=await hostedQuery(`select e.id,e.current_version_id,e.side,l.category,l.modality,v.accepted_text,
  (select jsonb_agg(jsonb_build_object('kind',b.kind,'space',b.embedding_space,
   'sha256',encode(extensions.digest(convert_to(b.embedding::text,'UTF8'),'sha256'),'hex')) order by b.kind)
   from entry_embeddings b where b.entry_version_id=e.current_version_id) embeddings
  from entries e join entry_versions v on v.id=e.current_version_id
  join entry_labels l on l.entry_version_id=e.current_version_id
  where e.scope_id='${scope}' and e.state='active' and e.id in (${targets.map((r:any)=>`'${r.id}'`).join(',')}) order by e.id`);
 if(rows.length!==12)throw Error('Live target set incomplete');
 for(const r of rows){
  const old=targets.find((t:any)=>t.id===r.id);
  if(r.current_version_id!==old.version||r.accepted_text!==old.text||r.side!=='dream'||r.category!=='feedback'||
   r.modality!=='conversation'||r.embeddings?.length!==2||r.embeddings.some((b:any)=>b.space!=='openai-te3s-1536'))throw Error('Live target/provenance mismatch');
 }
 const manifest={prepared_at:new Date().toISOString(),scope,original_labels_sha256:report.labels_sha256,
  targets:rows,max_operations_per_invocation:2,total_targets:12,
  independent_caps:{label12:5,score_new:25,aggregate_qa:300},
  execution_enabled:false,authorization:'Await free-checkpoint report and main agent explicit activation. Original pass remains closed.',
  invariants:['Only these12 entry/version IDs','Copy both existing embeddings; zero embed requests',
   'Persist and resume each resulting version; never reset pass or ledger',
   'Retain original tuples; copy cached judgments to identical-text relabeled versions before scoring only uncached new candidate tuples',
   'Open only one independent031 stage at a time; cap counts actual plus unresolved linked reservations',
   'On uncertain in-flight operation or budget/provider failure stop and report; no automatic new authorization'],
 };
 await writeFile('generated-artifacts/cp-2-corrective-targets.json',JSON.stringify(manifest,null,2));
 return {target_count:12,sha256:sha(rows),execution_enabled:false};
}
if(process.argv.includes('--capture-before')){
 await writeFile('generated-artifacts/cp-2-free-before.json',JSON.stringify(await capture(),null,2));
 console.log('Free-correction before evidence captured; no paid calls.');
}else if(process.argv.includes('--report')){
 const before=JSON.parse(await readFile('generated-artifacts/cp-2-free-before.json','utf8')),after=await capture();
 const old=new Map(before.rows.map((r:any)=>[r.id,r]));
 if(after.rows.length!==before.rows.length||after.rows.some((r:any)=>!old.has(r.id)))throw Error('Score history membership changed');
 let current=0,archived=0,cleaned=0;
 for(const row of after.rows){
  const prior=old.get(row.id) as any;
  if(sha(row.dims)!==sha(prior.dims))throw Error('Saved dimensions changed');
  if(prior.llm_score!==null&&row.provider_total!==prior.llm_score)throw Error('Original provider total not retained');
  if(row.status==='current'&&prior.llm_score!==null){
   const expected=Math.max(0,Math.min(100,Math.round(keys.reduce((n,k)=>n+Number(row.dims[k]),0)*2)));
   if(row.llm_score!==expected||row.reason!==prior.reason?.replaceAll('\u2014','-'))throw Error('Derived current score/reason mismatch');
   current++;if(row.reason!==prior.reason)cleaned++;
  }else if(row.status==='superseded'){
   if(row.llm_score!==prior.llm_score||row.reason!==prior.reason)throw Error('Archived judgment changed');archived++;
  }
 }
 if(sha(before.budget)!==sha(after.budget)||['versions','labels','embeddings'].some(k=>before.safety[k]!==after.safety[k]))throw Error('Spend or accepted-data membership changed');
 const pre=metrics(before.rows.filter((r:any)=>r.scope_id===scope)),post=metrics(after.rows.filter((r:any)=>r.scope_id===scope));
 const dimensions=before.rows.filter((r:any)=>r.dims).flatMap((r:any)=>keys.map(k=>Number(r.dims[k])));
 const founderDimensions=before.rows.filter((r:any)=>r.scope_id===scope&&r.dims).flatMap((r:any)=>keys.map(k=>Number(r.dims[k])));
 const targetPlan=await prepareTargets();
 const [candidatePlan]=await hostedQuery(`with c as (
  select d.current_version_id dream,c.give_version_id from entries d
  cross join lateral candidate_gives(d.current_version_id) c
  where d.scope_id='${scope}' and d.side='dream' and d.state='active')
  select count(*) selected_tuples,count(*) filter(where s.llm_score is not null) already_scored,
   count(*) filter(where s.llm_score is null) not_yet_scored,
   (select candidate_scope_limit('${scope}')) k
  from c left join match_scores s on s.dream_version_id=c.dream and s.give_version_id=c.give_version_id
   and s.scorer_version=1 and s.status='current'`);
 const result={captured_at:after.captured_at,status:post.thresholds[50]>=30?'PASSED':'FAILED',
  amendment:'CP2 gate is only at least30 Give-only person pairs at50. Label audit remains reported, not gated.',
  before:pre,after:post,blocking_labels_reported:12,paid_calls:0,
  audit:{all_current_recomputed:current,archived_preserved:archived,reasons_cleaned:cleaned,rows_before:before.rows.length,rows_after:after.rows.length,
   observed_dimension_min:Math.min(...dimensions),observed_dimension_max:Math.max(...dimensions),schema_max:100,
   founder_dimension_min:Math.min(...founderDimensions),founder_dimension_max:Math.max(...founderDimensions),
   policy:'Exact clamp(round(sum of five saved components*2),0,100). No legacy normalization. Values above10 may saturate100.'},
  safety:after.safety,budget:after.budget,target_plan:targetPlan,candidate_plan_before_relabel:candidatePlan,raw_before_sha256:sha(before),raw_after_sha256:sha(after),
  deployment:'030 hosted; new code requires owner Publish.031 is prepared for independent5c/25c corrective stages, initially not authorized/open. No paid execution here.'};
 await writeFile('generated-artifacts/cp-2-free-after.json',JSON.stringify(after,null,2));
 await writeFile('generated-artifacts/cp-2-free-report.json',JSON.stringify(result,null,2));
 const top=post.top10.map((p:any,i:number)=>{
  const r=(p.ab?.llm_score??-1)>=(p.ba?.llm_score??-1)?p.ab:p.ba;
  return `### ${i+1}. ${r.dream_name} / ${r.counterpart_name}: ${p.headline} headline, ${r.llm_score} directed\n\nDream: ${r.dream_text}\n\nGive: ${r.counterpart_text}\n\nReason: ${r.reason}\n`;
 }).join('\n');
 const md=`# CP-2 free corrective checkpoint: ${result.status}\n\n${result.amendment}\n\n| Give-only person pairs | >=50 | >=60 | >=75 | Reciprocal |\n|---|---:|---:|---:|---:|\n| Before | ${pre.thresholds[50]} | ${pre.thresholds[60]} | ${pre.thresholds[75]} | ${pre.reciprocal} |\n| After exact server formula | ${post.thresholds[50]} | ${post.thresholds[60]} | ${post.thresholds[75]} | ${post.reciprocal} |\n\nSaved Give directed scores ${post.scored}; mirrors ${post.mirrors}. Labels still12 blocking/144, reported only. No relabel, embed or new candidate scoring executed. K30 now selects by completed active members under100; K15 applies from100. New candidates are not claimed as scored. Existing tuples remain.\n\n## Free-change evidence\n\n${current} current scored rows recalculated across all scopes; ${archived} archived rows retained with identical dimensions, old scores and reasons. Original provider totals retained in audit-only provider_total for every existing scored row. ${cleaned} current reasons cleaned. All${after.rows.length} score rows retained; version, label and embedding counts unchanged. Recorded dimensions span${Math.min(...dimensions)}..${Math.max(...dimensions)}, schema allows0..100. No invented divide-by10 or legacy normalization; exact owner formula may saturate historical high-range values.\n\n## Cents and next authorization\n\nFree spend0c. Original Founder pass actual46.964649c remains closed. QA actual${after.budget.actual}c plus unknown${after.budget.open}c unchanged. Independent corrective caps are5c for exactly12 validated relabel targets and separate25c for new score tuples, both including unresolved reservations; they do not consume the old pass's remaining balance. Aggregate300c unchanged. Prepared manifest is execution-disabled.031 must be deployed and a stage explicitly activated after this checkpoint is reported. No paid stage opened, no publish, no Phase3/4.\n\nNew worker matching revision: score-total-k30-v1-20261118. Owner Publish is required to activate the classifier example and TypeScript K30 path; database trigger already enforces derived totals and punctuation. Compatibility work/conversation is0.7 both directions.\n\n## Top10 from fixed saved data\n\n${top}\n\nEvidence: generated-artifacts/cp-2-free-report.json, cp-2-free-before.json, cp-2-free-after.json and cp-2-corrective-targets.json. The original CP2 report remains preserved, not overwritten.\n`;
 const runnerNote=`\n## Prepared bounded corrective runner, not executed\n\nscripts/founder-dinner-corrective-run.ts requires explicit post-report owner approval flags, the published score-total-k30-v1-20261118 worker, migration031, paused QA scopes and closed original pass. Default bound2 operations, hard maximum3. Exact12 audited IDs and both embedding hashes are checked; unchanged-text paid judgments are copied to the relabeled version, with provider audit totals and old tuples retained. Only uncached candidate tuples are scored in the later separate stage. Each stage closes between bounded calls and stops on budget, provider or uncertain-outcome failures. No automatic restart or reservation release.\n\nCurrent pre-relabel K30 plan, not paid output: ${JSON.stringify(candidatePlan)}. It will be re-evaluated after label correction. The old1080 saved scored tuples remain; missing new candidates are not counted as scored.\n`;
 await writeFile('docs/mvp-checkpoints/CP-2-free-correction.md',md+runnerNote);
 const escaped=md.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 await writeFile('generated-artifacts/cp-2-free-report.html',`<!doctype html><html lang="en"><meta charset="utf-8"><title>CP2 free correction</title><style>body{max-width:1000px;margin:32px auto;padding:0 24px;font:15px/1.6 system-ui}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style><pre>${escaped}${runnerNote.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}</pre></html>`);
 console.log(JSON.stringify({status:result.status,before:pre.thresholds,after:post.thresholds,reciprocal_before:pre.reciprocal,reciprocal_after:post.reciprocal,audit:result.audit,budget:after.budget,targets:targetPlan}));
}else throw Error('Only --capture-before or --report is supported. This is not a paid runner.');
