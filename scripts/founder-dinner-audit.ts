import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {hostedQuery} from './hosted-query.js';
import {founderDinnerPeople} from './founder-dinner-data.js';
import {founderIds,founderId,founderBudget} from './founder-dinner-run.js';

export function distribution(values:number[]){
 const sorted=[...values].sort((a,b)=>a-b);
 const quantile=(p:number)=>{const i=(sorted.length-1)*p,l=Math.floor(i),u=Math.ceil(i);return sorted.length?sorted[l]+(sorted[u]-sorted[l])*(i-l):null;};
 return {n:sorted.length,min:sorted[0]??null,p25:quantile(.25),median:quantile(.5),p75:quantile(.75),max:sorted.at(-1)??null};
}
export function pearson(rows:any[]){
 if(rows.length<2)return null;
 const mx=rows.reduce((s,r)=>s+Number(r.prescore),0)/rows.length,my=rows.reduce((s,r)=>s+Number(r.llm_score),0)/rows.length;
 let xy=0,xx=0,yy=0;for(const r of rows){const x=Number(r.prescore)-mx,y=Number(r.llm_score)-my;xy+=x*y;xx+=x*x;yy+=y*y;}
 return xx&&yy?xy/Math.sqrt(xx*yy):null;
}
function personPairs(rows:any[]){
 const grouped=new Map<string,any>();
 for(const r of rows){
  const [a,b]=[r.dream_person_id,r.counterpart_person_id].sort(),key=`${a}:${b}`;
  const p=grouped.get(key)??{person_a:a,person_b:b,ab:null,ba:null};
  const side=r.dream_person_id===a?'ab':'ba';
  if(!p[side]||r.llm_score>p[side].llm_score)p[side]=r;
  grouped.set(key,p);
 }
 return [...grouped.values()].map(p=>({...p,best_ab:p.ab?.llm_score??0,best_ba:p.ba?.llm_score??0,
  reciprocal:(p.ab?.llm_score??0)>=50&&(p.ba?.llm_score??0)>=50,
  headline_score:Math.max(p.ab?.llm_score??0,p.ba?.llm_score??0)+
   ((p.ab?.llm_score??0)>=50&&(p.ba?.llm_score??0)>=50?8:0)})).sort((a,b)=>b.headline_score-a.headline_score||a.person_a.localeCompare(b.person_a));
}
const scope=founderIds.scope;
const labels=await hostedQuery(`select e.id,e.current_version_id,e.person_id,e.side,e.position,p.display_name,
 v.accepted_text,v.slots,l.* from entries e join people p on p.id=e.person_id
 join entry_versions v on v.id=e.current_version_id left join entry_labels l on l.entry_version_id=v.id
 where e.scope_id='${scope}' and e.state='active' order by p.display_name,e.side,e.position`);
const scores=await hostedQuery(`select s.*,d.person_id dream_person_id,g.person_id counterpart_person_id,
 g.side counterpart_side,dp.display_name dream_name,gp.display_name counterpart_name,
 dv.accepted_text dream_text,gv.accepted_text counterpart_text
 from match_scores s join entries d on d.current_version_id=s.dream_version_id and d.state='active'
 join entries g on g.current_version_id=s.give_version_id and g.state='active'
 join entry_versions dv on dv.id=d.current_version_id join entry_versions gv on gv.id=g.current_version_id
 join people dp on dp.id=d.person_id join people gp on gp.id=g.person_id
 where s.scope_id='${scope}' and s.status='current' and s.scorer_version=1 order by s.id`);
const terms=await hostedQuery('select id,kind,canonical from taxonomy_terms order by id');
const [inventory]=await hostedQuery(`select
 (select matching_paused from scopes where id='${scope}') paused,
 (select count(*) from scope_memberships where scope_id='${scope}' and left_at is null) members,
 (select count(*) from entry_embeddings b join entries e on e.current_version_id=b.entry_version_id
  where e.scope_id='${scope}' and b.embedding_space='openai-te3s-1536') openai_vectors,
 (select count(*) from scoring_jobs where scope_id='${scope}' and status='running') running_jobs,
 (select count(*) from match_scores where scope_id='${scope}' and status<>'current') excluded_stale_scores`);
const spend=await hostedQuery(`select l.kind,count(*) calls,sum(l.cents) cents,sum(l.tokens_in) tokens_in,
 sum(l.tokens_out) tokens_out,sum(l.tokens_cached) tokens_cached from ai_spend_ledger l
 where l.organization_id='${founderIds.org}' and not l.reservation group by l.kind order by l.kind`);
const batches=await hostedQuery(`select id,status,validation_failures,failure_code,candidate_ids from score_batches where scope_id='${scope}' order by created_at`);
const pass=(await hostedQuery(`select * from qa_paid_passes where id='${founderIds.pass}'`))[0];
const safety=await hostedQuery(`select s.id,s.name,s.matching_paused,o.ai_budget_cents,
 (select count(*) from entries e where e.scope_id=s.id and e.state='active') active_entries,
 (select count(*) from scope_memberships m where m.scope_id=s.id and m.left_at is null and m.onboarding_completed_at is not null) onboarded,
 (select count(*) from scoring_jobs j where j.scope_id=s.id and j.status='running') running_jobs,
 (select coalesce(sum(l.cents),0) from ai_spend_ledger l where l.organization_id=s.organization_id and not l.reservation) actual_cents,
 (select coalesce(sum(l.cents),0) from ai_spend_ledger l left join ai_spend_resolutions r on r.reservation_id=l.id
  where l.organization_id=s.organization_id and l.reservation and r.reservation_id is null) unknown_cents
 from scopes s join organizations o on o.id=s.organization_id
 where s.id in ('${scope}','6a46bae6-f99c-4ae2-a6c2-3fece8e824d9') order by s.id`);
const budget=await founderBudget();
const state=JSON.parse(await readFile('generated-artifacts/cp-2-pass-1.json','utf8'));
const snapshot={captured_at:new Date().toISOString(),scope,labels,scores,terms,inventory,spend,batches,pass,budget,state};
const serialized=JSON.stringify(snapshot,null,2);
await writeFile('generated-artifacts/cp-2-snapshot.json',serialized);
const labelHash=createHash('sha256').update(JSON.stringify(labels)).digest('hex');
let manual:any;try{manual=JSON.parse(await readFile('generated-artifacts/cp-2-manual-review.json','utf8'));}catch(e:any){if(e.code!=='ENOENT')throw e;}
const manualValid=manual?.labels_sha256===labelHash&&manual?.reviewed_entry_ids?.length===labels.length&&
 new Set(manual.reviewed_entry_ids).size===labels.length&&labels.every(r=>manual.reviewed_entry_ids.includes(r.id));
const perEntry=labels.map((r,index)=>{
 const p=founderDinnerPeople.find(p=>founderId(p.email)===r.person_id)!;
 const f=p.entries.find(e=>e.side===r.side&&e.position===r.position)!;
 const modality=f.category==='investors'?(f.side==='dream'?'intro':'money'):f.category==='customers'?'commitment':
  f.category==='hiring'?(f.side==='dream'?'commitment':'intro'):
  f.category==='feedback'?'work':f.category==='intro'?'intro':'conversation';
 const automatic=[];
 if(r.category!==f.category)automatic.push({field:'category',severity:'blocking',actual:r.category,expected:f.category,reason:'Accepted selected category differs from fixture category.'});
 if(r.modality!==modality)automatic.push({field:'modality',severity:'blocking',actual:r.modality,expected:modality,reason:'Actual transaction differs from explicit text: investment, paid pilot, hire/referral, prototype review, introduction or one call.'});
 return {review_index:index+1,id:r.id,version:r.current_version_id,name:r.display_name,side:r.side,position:r.position,
  text:r.accepted_text,slots:r.slots,actual:{category:r.category,category_source:r.category_source,modality:r.modality,
   who_tags:r.who_tags,self_tags:r.self_tags,provider_tags:r.provider_tags,who_for_tags:r.who_for_tags,
   domain_tags:r.domain_tags,stage_tags:r.stage_tags,no_signal:r.no_signal,proof_strength:r.proof_strength},
  expected:{category:f.category,modality,who:f.who,self:f.self,provider_evidence:f.proof,
   transaction_note:f.category==='investors'&&f.side==='dream'?
    'The immediate explicit ask is to meet two investors considering checks, not an unconditional investment. Intro is supported by this text; do not infer a modality error solely from the investors category.':
    'Classify the explicit transaction, not a category keyword.'},
  reviewed:!!manualValid,findings:[...automatic,...(manualValid?manual.findings.filter((v:any)=>v.entry_id===r.id):[])]};
});
const blocking=perEntry.filter(r=>r.findings.some(f=>f.severity==='blocking'));
const scored=scores.filter(s=>s.llm_score!==null),gives=scored.filter(s=>s.counterpart_side==='give'),mirrors=scored.filter(s=>s.counterpart_side==='dream');
const givePairs=personPairs(gives),mirrorPairs=personPairs(mirrors),allPairs=personPairs(scored);
const counts=(pairs:any[])=>Object.fromEntries([50,60,75].map(b=>[b,pairs.filter(p=>p.headline_score>=b).length]));
const stats=(rows:any[])=>({...distribution(rows.map(r=>Number(r.llm_score))),pearson_prescore:pearson(rows)});
const top=givePairs.slice(0,10),bottom=givePairs.filter(p=>p.headline_score>=50).sort((a,b)=>a.headline_score-b.headline_score).slice(0,5);
const complete=!!state.finishedAt&&labels.length===144&&Number(inventory.openai_vectors)===288&&state.scored===72&&manualValid;
const dimensions=['direct','indirect','velocity','context','actionability'];
const componentGroups={all_components_at_most10:scored.filter(r=>dimensions.every(k=>r.dims[k]<=10)),
 any_component_above10:scored.filter(r=>dimensions.some(k=>r.dims[k]>10))};
const vectorGroups=new Map<string,any[]>();
for(const row of scored){
 const key=dimensions.map(k=>row.dims[k]).join(',');
 vectorGroups.set(key,[...(vectorGroups.get(key)??[]),row]);
}
const inconsistentVectors=[...vectorGroups.entries()].filter(([,rows])=>new Set(rows.map(r=>r.llm_score)).size>1)
 .map(([vector,rows])=>({dimensions,vector:vector.split(',').map(Number),
  totals:[...new Set(rows.map(r=>r.llm_score))].sort((a,b)=>a-b),
  low:rows.reduce((a,b)=>a.llm_score<b.llm_score?a:b),high:rows.reduce((a,b)=>a.llm_score>b.llm_score?a:b)}))
 .sort((a,b)=>(b.totals.at(-1)!-b.totals[0])-(a.totals.at(-1)!-a.totals[0]));
const sourceHashes=Object.fromEntries(await Promise.all([
 'scripts/founder-dinner-data.ts','scripts/founder-dinner-run.ts','src/server/ai/openai.ts',
 'src/server/labeling/classifier.ts','supabase/migrations/20261118002900_founder_dinner_cp2_budget.sql',
].map(async path=>[path,createHash('sha256').update(await readFile(path)).digest('hex')])));
const result={captured_at:snapshot.captured_at,snapshot_sha256:createHash('sha256').update(serialized).digest('hex'),
 provenance:{source_commit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),source_sha256:sourceHashes},
 labels_sha256:labelHash,complete,pass_status:complete?(blocking.length<15&&givePairs.filter(p=>p.headline_score>=50).length>=30?'PASSED':'FAILED'):'PARTIAL',
 rubric:'Blocking only wrong category, wrong transaction modality or contradicted recipient/helper/provider capability. Plausible extra roles alongside correct core are cosmetic. Domain/stage-only findings are supplemental. Category is user-selected and preserved, not an unconstrained classifier accuracy measurement.',
 label_audit:{reviewed:!!manualValid,available:labels.length,denominator:144,blocking_entries:blocking.length,
  cosmetic_findings:perEntry.flatMap(r=>r.findings).filter(f=>f.severity==='cosmetic').length,
  supplemental_findings:manualValid?manual.supplemental.length:0,
  counts_provisional:!manualValid,per_entry:perEntry,manual_review:manualValid?manual:null},
 inventory,budget,spend,pass,state,score_batches:batches,readonly_safety:safety,
 quality_observations:{identical_dimension_vectors_with_different_totals:inconsistentVectors.length,
  examples:inconsistentVectors.slice(0,4),
  em_dash_reason_ids:scored.filter(r=>r.reason.includes('\u2014')).map(r=>r.id),
  note:'Read-only observations, not fixes. Totals, dimensions and full reasons remain exactly as returned and stored. No post-hoc normalization or added checkpoint threshold.'},
 populations:{current_directed:scored.length,current_prescore_only:scores.length-scored.length,
  give_directed:gives.length,mirror_directed:mirrors.length,excluded_stale:inventory.excluded_stale_scores,
  distribution:'Current scorer_version1, active current versions, non-null actual llm_score only; no prescore fallback. Prescore-only, rejected invalid batches and stale tuples excluded.'},
 give_only:{person_pairs:givePairs.length,thresholds:counts(givePairs),directed_thresholds:Object.fromEntries([50,60,75].map(b=>[b,gives.filter(s=>s.llm_score>=b).length])),
  reciprocal:givePairs.filter(p=>p.reciprocal).length,distribution:stats(gives),top10:top,bottom5_above50:bottom},
 mirrors:{person_pairs:mirrorPairs.length,thresholds:counts(mirrorPairs),distribution:stats(mirrors),directed_scores:mirrors},
 all_current:{thresholds:counts(allPairs),reciprocal:allPairs.filter(p=>p.reciprocal).length,distribution:stats(scored)},
 component_scale_observations:Object.fromEntries(Object.entries(componentGroups).map(([k,rows])=>[k,stats(rows)])),
 pair_rule:'Deduplicate people unordered. Each direction uses its best eligible actual llm_score. Headline=max(best_ab,best_ba)+8 only when both directions>=50. CP2 target uses Give-only person pairs; mirror scores are separate.',
 caveats:['No model-response text is invented. Failed-format outputs are not partially persisted.',
  'Fixture is fictional and separate from Dream QA. Existing QA history and unknown reservations retained.',
  'A partial budget stop is not a passing quality checkpoint, even if observed subset thresholds look favorable.',
  'No real organizer or attendee email sent. Digest stays disabled. No Phase3 started.'],
};
await writeFile('generated-artifacts/cp-2-report.json',JSON.stringify(result,null,2));
const csv=(v:unknown)=>`"${String(typeof v==='object'?JSON.stringify(v):v??'').replaceAll('"','""')}"`;
await writeFile('generated-artifacts/cp-2-label-audit.csv',[
 ['review_index','id','version','name','side','position','text','expected','actual','reviewed','findings'].join(','),
 ...perEntry.map(r=>[r.review_index,r.id,r.version,r.name,r.side,r.position,r.text,r.expected,r.actual,r.reviewed,r.findings].map(csv).join(',')),
].join('\n'));
await writeFile('generated-artifacts/cp-2-directed-scores.csv',[
 ['dream_name','counterpart_name','counterpart_side','llm_score','prescore','dims','reason','dream_text','counterpart_text'].join(','),
 ...scored.map(r=>[r.dream_name,r.counterpart_name,r.counterpart_side,r.llm_score,r.prescore,r.dims,r.reason,r.dream_text,r.counterpart_text].map(csv).join(',')),
].join('\n'));
const pairText=(p:any,i:number)=>{
 const r=(p.ab?.llm_score??-1)>=(p.ba?.llm_score??-1)?p.ab:p.ba;
 return `### ${i+1}. ${r.dream_name} / ${r.counterpart_name}: headline ${p.headline_score}, directed ${r.llm_score}\n\nDream: ${r.dream_text}\n\nGive: ${r.counterpart_text}\n\nDimensions: ${JSON.stringify(r.dims)}\n\nFull saved reason: ${r.reason}\n\nPrescore: ${r.prescore}. Reciprocal: ${p.reciprocal}. Other-direction best: ${r===p.ab?p.best_ba:p.best_ab}.\n`;
};
const report=`# CP-2: Founder dinner match quality\n\nStatus: **${result.pass_status}**. Captured ${snapshot.captured_at}.\n\nOne authorized pass ${pass?.id}, scope ${scope}. Cap50c; aggregate QA cap300c. No second pass or Phase3.\n\n## Completion and budgets\n\nPrepared ${state.prepared}/144; processed ${state.scored}/72 Dream lists; vectors ${inventory.openai_vectors}/288; manual semantic review ${manualValid?'complete for available entries':'NOT COMPLETE'}.\n\n${state.error?`Stop reason: ${state.error}. No retry, cap extension or reservation release.\n`:''}\nFounder actual ${budget.pass_actual}c; Founder unknown open ${budget.pass_open}c. All QA actual ${budget.actual}c plus unknown open ${budget.open}c. Original baseline actual69.775448c plus unknown6.397770c retained. Token-backed actual by call type:\n\n\`\`\`json\n${JSON.stringify(spend,null,2)}\n\`\`\`\n\n## Label audit\n\nAvailable ${labels.length}/144. Blocking ${blocking.length}${manualValid?'':' PROVISIONAL, role review incomplete'}; target under15/144. ${result.rubric}\n\nThe attached CSV/JSON contains every accepted text, exact observed fields, expected explicit transaction and role evidence, and each manual field decision. Missing entries are never counted as correct. Supplemental domain/stage findings stay separate from blocking count.\n\n## Scored populations and person pairs\n\n${result.populations.distribution}\n\n${result.pair_rule}\n\n| Population | Directed scored | Person pairs | >=50 | >=60 | >=75 | Reciprocal |\n|---|---:|---:|---:|---:|---:|---:|\n| Give-only (target>=30 at50) | ${gives.length} | ${givePairs.length} | ${counts(givePairs)[50]} | ${counts(givePairs)[60]} | ${counts(givePairs)[75]} | ${result.give_only.reciprocal} |\n| Mirrors only | ${mirrors.length} | ${mirrorPairs.length} | ${counts(mirrorPairs)[50]} | ${counts(mirrorPairs)[60]} | ${counts(mirrorPairs)[75]} | ${mirrorPairs.filter(p=>p.reciprocal).length} |\n| All scored, not target | ${scored.length} | ${allPairs.length} | ${counts(allPairs)[50]} | ${counts(allPairs)[60]} | ${counts(allPairs)[75]} | ${result.all_current.reciprocal} |\n\nCurrent prescore-only ${scores.length-scored.length}; stale excluded ${inventory.excluded_stale_scores}. Give directed threshold counts: ${JSON.stringify(result.give_only.directed_thresholds)}.\n\n## llm_score distributions and Pearson correlation with prescore\n\n\`\`\`json\n${JSON.stringify({all:result.all_current.distribution,give:result.give_only.distribution,mirror:result.mirrors.distribution},null,2)}\n\`\`\`\n\n## Top10 Give-only person pairs\n\n${top.length?top.map(pairText).join('\n'):'No saved scored pairs available.'}\n\n## Bottom5 Give-only person pairs at or above50\n\n${bottom.length?bottom.map(pairText).join('\n'):'No saved scored pairs at50 available.'}\n\n## Mirror directed scores\n\n${mirrors.length?mirrors.map(r=>`- ${r.dream_name} / ${r.counterpart_name}: ${r.llm_score}; ${r.reason}`).join('\n'):'No saved mirror scores available.'}\n\n## Provenance and safeguards\n\nSnapshot SHA256 ${result.snapshot_sha256}. Labels SHA256 ${labelHash}. Exact ledger tokens/cents are exported; no estimates substituted for actual usage. Migration029 installed via selective Supabase CLI, with022/023 deliberately excluded. Default40 and original A3 scoped60 unchanged. Aggregate reservation guard serializes all QA reservations across organizations before their individual organization locks and includes historical actual plus all unresolved reservations. Pass closes between bounded invocations; both QA scopes stay paused; no background job races. No fixture deletion. No emails. Existing scorer weights/base judgment unchanged beyond CP1's authorized mirror instruction.\n\nOffline backend59/59, focused scoped50/aggregate300 budget test, operator typecheck and diff checks passed before paid execution. No app/workflow start or restart. Public preview was visually checked during CP1; signed-in matching UI not verified in this backend-only checkpoint.\n\nFuture Phase6.4 owner amendment remains separate100c/Thanksgiving1000c, not applied here.\n`;
await mkdir('docs/mvp-checkpoints',{recursive:true});
const details=`\n## Manual rubric decisions and precision findings\n\n${manualValid?JSON.stringify(manual.transaction_decisions,null,2):'Manual review incomplete.'}\n\nCosmetic findings ${result.label_audit.cosmetic_findings}; supplemental domain-only findings ${result.label_audit.supplemental_findings}. Blocking entries:\n\n${blocking.map(r=>`- ${r.name}, ${r.side}${r.position}: ${r.findings.filter(f=>f.severity==='blocking').map(f=>`${f.field}: ${f.actual} -> ${f.expected}`).join('; ')}`).join('\n')}\n\n## Component-scale observations\n\nActual returned values, no normalization and no added quality gate:\n\n\`\`\`json\n${JSON.stringify(result.component_scale_observations,null,2)}\n\`\`\`\n\n${inconsistentVectors.length} identical five-dimension vectors received differing totals. Example vector [${inconsistentVectors[0]?.vector.join(',')??''}] in [${dimensions.join(',')}] order has totals [${inconsistentVectors[0]?.totals.join(',')??''}]. Exact scored-row witnesses in JSON. This run did not repair or rescale returned totals. The existing reciprocal bonus also gives the top person pair headline106 while its highest directed llm_score is98; these are distinct metrics, not a fabricated score above the provider maximum100.\n\n${result.quality_observations.em_dash_reason_ids.length} raw provider reasons contain the prohibited em dash character. Exact stored values and row IDs are retained in JSON/CSV, not silently edited. No attendee copy or validation fix was made after the failed checkpoint.\n\n## Post-pass safety\n\n\`\`\`json\n${JSON.stringify(safety,null,2)}\n\`\`\`\n\nPass closed: ${!!pass?.closed_at}. Both QA scopes remain paused. Original unknown liability retained. After39 Dream lists, the operator's read-only resume checks were changed from per-entry queries to bulk cached reads. No prompts, weights, accepted text, versions, embeddings, candidate ordering or paid policy changed; this avoided repeated read-only requests and kept calls bounded.\n\nSource commit ${result.provenance.source_commit}; exact fixture/runner/prompt/migration hashes in JSON. The prepared fixture module's historical unseeded descriptor is not a live database-status field. Hosted seeding occurred only in this authorized Phase2.\n`;
await writeFile('docs/mvp-checkpoints/CP-2.md',report+details);
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
await writeFile('generated-artifacts/cp-2-report.html',`<!doctype html><html lang="en"><meta charset="utf-8"><title>CP-2 Founder dinner</title><style>body{margin:32px auto;max-width:1100px;padding:0 20px;font:15px/1.6 system-ui;color:#18202a}pre{white-space:pre-wrap;overflow-wrap:anywhere}a{color:#4537a0}</style><h1>Founder dinner CP-2: ${result.pass_status}</h1><pre>${escape(report+details)}</pre><h2>Complete label audit</h2>${perEntry.map(r=>`<section><h3>${r.review_index}. ${escape(r.name)}: ${r.side}${r.position}</h3><p>${escape(r.text)}</p><pre>${escape(JSON.stringify({expected:r.expected,actual:r.actual,reviewed:r.reviewed,findings:r.findings},null,2))}</pre></section>`).join('')}</html>`);
console.log(JSON.stringify({status:result.pass_status,prepared:state.prepared,scored:state.scored,labels_sha256:labelHash,blocking:blocking.length,reviewed:!!manualValid,give_counts:counts(givePairs),budget}));
