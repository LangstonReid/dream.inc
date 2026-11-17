import {readFile,writeFile} from 'node:fs/promises';

const escape=(v:unknown)=>String(v??'—').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const json=(v:unknown)=>escape(JSON.stringify(v??[],null,2));
const cents=(v:unknown)=>Number(v??0).toLocaleString('en-US',{maximumFractionDigits:8});
const table=(head:string[],rows:unknown[][])=>`<div class="scroll"><table><thead><tr>${head.map(h=>`<th>${escape(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(c=>`<td>${escape(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
function direction(d:any){
 const dims=d.dims??{};
 return `<p><strong>A / dreamer:</strong> ${escape(d.dreamer)}<br><strong>Dream · ${escape(d.dream_category)}:</strong> ${escape(d.dream)}</p>
 <p><strong>B / ${d.give_side==='dream'?'mirror counterpart':'giver'}:</strong> ${escape(d.giver)}<br><strong>${d.give_side==='dream'?'Mirror Dream':'Give'} · ${escape(d.give_category)}:</strong> ${escape(d.give)}</p>
 ${table(['Model total','Stage A prescore','Direct','Indirect','Velocity','Context','Actionability'],[
  [d.score??'Not model-scored',d.prescore,...['direct','indirect','velocity','context','actionability'].map(k=>dims[k]??'Not model-scored')]])}
 <p><strong>Stored reason:</strong> ${escape(d.reason??'No model reason exists for this direction.')}
 ${d.reason?`<small>(${d.reason.trim().split(/\s+/).length} words)</small>`:''}</p>`;
}
function pairs(rows:any[]){
 if(!rows.length)return '<p>No qualifying pairs in this snapshot.</p>';
 return rows.map((p,i)=>`<article><h3>${i+1}. ${escape(p.person_a)} ↔ ${escape(p.person_b)}</h3>
 <p><strong>Headline ${escape(p.headline_score)}</strong> · Reciprocal: ${p.reciprocal?'Yes':'No'} · Status: ${escape(p.status)}</p>
 ${(p.directions??[]).map((d:any,j:number)=>j?`<details><summary>Other matching direction</summary>${direction(d)}</details>`:direction(d)).join('')}</article>`).join('');
}
async function main(){
 const input=process.argv[2]??'generated-artifacts/qa-classifier-final.json';
 const output=process.argv[3]??'generated-artifacts/qa-classifier-audit.html';
 const r=JSON.parse(await readFile(input,'utf8'));
 const state=JSON.parse(await readFile('generated-artifacts/qa-classifier-pass.json','utf8'));
 const queued=Number(r.jobs?.queued??0),running=Number(r.jobs?.running??0);
 const complete=!!state.completedAt&&!queued&&!running;
 const spend=(r.pass_spend??[]) as any[];
 const total=spend.reduce((s,n)=>s+Number(n.actual_cents),0);
 const byKind=(kind:string)=>spend.find(n=>n.kind===kind);
 const monthCents=(kind:string)=>(r.ledger??[]).filter((n:any)=>n.kind===kind).reduce((s:number,n:any)=>s+Number(n.actual_cents),0);
 const p=r.pair_counts??{},a=r.ranked_pair_counts??{};
 const labels=(r.random_labels??[]).map((l:any,i:number)=>`<article><h3>${i+1}. ${escape(l.side)} · ${escape(l.category)}</h3>
 <blockquote>${escape(l.accepted_text)}</blockquote>${table(['Field','Value'],[
 ['modality',l.modality],['domain_tags',JSON.stringify(l.domain_tags)],['who_tags',JSON.stringify(l.who_tags)],
 ['provider_tags',JSON.stringify(l.provider_tags)],['who_for_tags',JSON.stringify(l.who_for_tags)],['self_tags',JSON.stringify(l.self_tags)],
 ['tags_raw',JSON.stringify(l.tags_raw)],['proof_strength',l.proof_strength===null?'null':l.proof_strength],
 ['labeler',l.labeler],['label_version',l.label_version]])}</article>`).join('');
 const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Dream QA classification and matching audit</title><style>
 body{font:16px/1.6 system-ui,sans-serif;color:#172036;background:#fff;margin:40px auto;max-width:1100px;padding:0 24px}
 h1,h2,h3{line-height:1.25}h2{margin-top:48px;border-top:1px solid #dfe5ed;padding-top:24px}
 article{border:1px solid #dfe5ed;border-radius:12px;padding:20px;margin:20px 0;break-inside:avoid}
 table{border-collapse:collapse;width:100%;font-size:14px}td,th{text-align:left;vertical-align:top;padding:10px;border-bottom:1px solid #e4e8ee;white-space:pre-wrap;overflow-wrap:anywhere}
 th{background:#f2f5fa}.scroll{overflow:auto}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f4f6fa;padding:20px;border-radius:12px}
 blockquote{border-left:3px solid #3f8a80;margin-left:0;padding-left:16px}.note{padding:18px;background:#f0f7f5;border-radius:12px}small{color:#596577}
 </style></head><body><h1>Dream QA: classifier and matching audit</h1>
 <p>Snapshot: <strong>${escape(r.captured_at)}</strong><br>Pass began: ${escape(r.pass_started_at)}<br>
 Status: <strong>${complete?'Queue drained; see failed-job count below':'Interim — work remains'}</strong></p>
 ${r.semantic_audit?`<section style="border:2px solid #b23b3b;padding:20px;border-radius:12px"><h2 style="margin-top:0;border:0">Accuracy acceptance: ${escape(r.semantic_audit.status)}</h2><p>Finished jobs do not establish correct labels or trustworthy matches. Further paid reruns have stopped.</p><pre>${json(r.semantic_audit)}</pre></section>`:''}
 <p class="note">Only Dream QA fixture entries were reseeded, relabeled and rescored. No pairs were accepted or skipped. The scorer prompt, models and five-dimension scoring settings were not changed. Stage A received the requested separate half-credit raw-tag overlap component.</p>
 <h2>1. Conversion / relabeling</h2>
 <p>OpenAI-ready current entries: ${escape(r.conversion?.converted)} / ${escape(r.conversion?.total)}.
 Classifier version: ${escape(r.classifier_version)}.
 Changed-text entries reseeded: ${escape(state.reseeded)}. Relabeling copied existing vectors rather than calling embeddings again.</p>
 ${(state.previousStages??[]).length?'<p>An earlier completed stage failed the semantic audit. This snapshot reflects the latest completed stage, not an endorsement of its accuracy; spend includes all correction attempts and bounded tests.</p>':''}
 ${table(['Embedding space','Current vectors','All vectors including retained history'],(r.embeddings??[]).map((x:any)=>[x.embedding_space,x.current_versions,x.all_versions]))}
 ${table(['Labeler','Current labels','All labels including retained history'],(r.labels??[]).map((x:any)=>[x.labeler,x.current_versions,x.all_versions]))}
 <h3>Earlier stopped attempts</h3><pre>${json(state.failures??[])}</pre>
 <p>Response usage for rejected classifications remains charged in the pass ledger. An unresolved provider reservation is retained rather than assumed free.</p>
 <h3>Current role coverage</h3><pre>${json(r.label_coverage)}</pre>
 <h2>2. Jobs</h2>${table(['Scope','Queued','Running','Done','Failed'],[
 ['All Dream QA',r.jobs?.queued,r.jobs?.running,r.jobs?.done,r.jobs?.failed],
 ['This pass',r.pass_jobs?.queued,r.pass_jobs?.running,r.pass_jobs?.done,r.pass_jobs?.failed]])}
 <h3>By job kind</h3><pre>${json(r.jobs_by_kind)}</pre><h3>Failed job details</h3><pre>${json(r.failed_jobs)}</pre>
 <h2>3. Spend — cents, not dollars</h2>
 ${table(['Kind','Actual cents this request','Current-month actual cents','This request’s response rows'],['label','embed','score','why'].map(k=>[k,cents(byKind(k)?.actual_cents),cents(monthCents(k)),byKind(k)?.actual_rows??0]))}
 ${table(['Measure','Cents'],[['Actual this pass',cents(total)],['All current-month actual',cents(r.budget?.actual_cents)],
 ['Open reservations',cents(r.budget?.open_reservation_cents)],['Dream QA budget',cents(r.budget?.budget_cents)],['Budget remaining after actual + open reservations',cents(r.budget?.remaining_cents)]])}
 <p>Actual means usage received and priced from response tokens. Open reservations are not asserted as billed usage; their outcome is unresolved.</p>
 <p>Open reservation count: ${(r.open_reservations??[]).length}.</p><pre>${json(r.open_reservations)}</pre>
 <h2>4. Dream QA pair_scores</h2>
 ${table(['Measure','All stored rows','Current ranked rows'],[['Total',p.total,a.total],['Headline ≥50',p.at_50_plus,a.at_50_plus],
 ['Headline ≥60',p.at_60_plus,a.at_60_plus],['Headline ≥75',p.at_75_plus,a.at_75_plus],['Reciprocal',p.reciprocal,a.reciprocal]])}
 <p>Stored rows may include withdrawn or stale historical pairs. Rankings below exclude stale/withdrawn pairs and require current-version score references.
 Headline retains the existing reciprocal bonus. A displayed direction uses the greatest model score, or Stage A prescore if no model score exists; missing model dimensions/reasons are explicitly identified.</p>
 <h2>5. Top ten pairs by headline score</h2>${pairs((r.selected_pairs??[]).filter((x:any)=>x.selection==='top'))}
 <h2>6. Lowest five pairs still clearing 50</h2><p>Only ${escape(a.at_50_plus??0)} current pairs clear 50. If fewer than five qualify, all qualifying pairs are shown without substituting historical results.</p>${pairs((r.selected_pairs??[]).filter((x:any)=>x.selection==='floor'))}
 <h2>7. Ten randomly sampled current labels</h2>${labels}
 <h2>Taxonomy candidates after relabeling</h2>
 <p>Current-label candidate rows: ${(r.taxonomy_candidates_current??[]).length}. Occurrences are the stored global candidate-row counts, not a separate QA-only counter.</p>
 ${table(['Term','Kind','Occurrences','Last seen'],(r.taxonomy_candidates_current??[]).map((x:any)=>[x.term,x.kind,x.occurrences,x.last_seen]))}
 <details><summary>All ${(r.taxonomy_candidates??[]).length} candidate rows with a retained Dream QA example, including history</summary>
 ${table(['Term','Kind','Occurrences','Last seen'],(r.taxonomy_candidates??[]).map((x:any)=>[x.term,x.kind,x.occurrences,x.last_seen]))}</details>
 <h3>Vocabulary totals</h3><pre>${json(r.taxonomy_sizes)}</pre><h3>Observed modalities</h3><pre>${json(r.modalities)}</pre>
 </body></html>`;
 await writeFile(output,html);
 console.log(`Wrote ${output}`);
}
main().catch(()=>{console.error('Report rendering failed; inspect the snapshot format.');process.exitCode=1;});
