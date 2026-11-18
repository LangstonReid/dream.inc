// Offline report generation only. No database/provider imports or network I/O.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const inputPath='generated-artifacts/a3-diagnostics.json';
const inputHash='4287060c15378e0ab3de6fc0ba48a71cc54a0adc9ba62c1795faeb16527ebef1';
const snapshotPath='generated-artifacts/cp-a-label-audit.json';
const snapshotHash='351e8911ad99ea4d3a267e017dd36c09e8d9e159d65b2ed68a88616b6fad28ae';
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const raw=await readFile(inputPath,'utf8'),snapshot=await readFile(snapshotPath,'utf8');
if(sha(raw)!==inputHash||sha(snapshot)!==snapshotHash)throw Error('Audit input changed. Re-review, do not silently reuse manual decisions.');
const prior=JSON.parse(raw);
const cohort=prior.diagnostic1.cohort as Array<any>;
if(cohort.length!==54||new Set(cohort.map(e=>e.entry_id)).size!==54||
  cohort.flatMap(e=>e.findings).length!==66)throw Error('Historical cohort changed');
const blockingAudiences=new Set([5,12,35,70,108,112,114,124,131]);
const withdrawnProviders=new Set([5,108,114,124]);
function decision(e:any,f:any):{severity:string;rationale:string}{
  const n=e.original_review_index;
  if(f.field==='modality')return {severity:'blocking',rationale:`The actual ${e.actual.modality} transaction conflicts with the explicit ${e.expected.modality.value} transaction. ${f.original_explanation}`};
  if(f.field==='provider_tags'&&withdrawnProviders.has(n))return {severity:'withdrawn',
    rationale:'Recruiting and coordinating cleanup teams directly supports the functional cleanup-organizer role. Retain the earlier false-positive withdrawal; the separate incorrect recipient remains blocking.'};
  if(f.field==='who_for_tags'&&blockingAudiences.has(n))return {severity:'blocking',rationale:
    [5,108,114,124].includes(n)
      ?'The entire audience is the student volunteers being supplied. The explicit asker is the cleanup organizer; supplied people and requester have been reversed.'
      :n===12?'The audience replaces the explicitly named ceramics instructor with beginner runner/student. This is a different functional recipient of the workshop slot, not an extra tag alongside the intended instructor.'
      :n===112?'The recipient student founder is replaced with advisor/educator. These are subject-related roles, not the specified owner asking for a prototype review.'
      :'The explicit recipient is a documentary filmmaker partnering on a film. Only topic-derived gardener/nonprofit-founder identities are returned; the requested filmmaker role is replaced, not retained with an extra plausible tag.'};
  if(f.field==='who_tags'&&n===134)return {severity:'blocking',
    rationale:'WHO explicitly asks for a volunteer coordinator to recruit a team. Student is the resource being recruited, not the coordinating capability requested; the needed helper role is absent.'};
  if(f.field==='who_for_tags'&&n===94)return {severity:'cosmetic',
    rationale:'Reopen the previously withdrawn beneficiary rationale as cosmetic: a volunteer handbook alone does not establish who would ask for translation. The correct pantry coordinator remains; a volunteer can plausibly also be that requester. There is no contradicted core recipient.'};
  if(f.field==='who_for_tags')return {severity:'cosmetic',rationale:
    n===137?'Founder is a valid broader recipient for the language-learning founder. Educator/student are plausible extra identities, not a contradiction of the retained founder role.'
      :n===54?'The correct ceramics-instructor recipient remains. The unrelated beginner-runner extra is a precision concern, but the text does not affirmatively contradict a second identity; it does not replace the intended recipient.'
      :'The correct core requester remains alongside an extra plausible or unproved specialty/identity. The text does not contradict that additional identity. Unsupported is not the same as contradicted under Phase 1.4.'};
  if(f.field==='self_tags')return {severity:'cosmetic',
    rationale:'The explicit cleanup-organizer SELF remains correct. Community-gardener is an unproved extra identity, not a contradiction; SELF is also outside the enumerated Phase 1.4 blocking person fields.'};
  if(f.field==='who_tags')return {severity:'cosmetic',rationale:n===27
    ?'Volunteer is broader than volunteer coordinator and loses precision, but does not contradict the requested functional help. A missing specialty is not itself a contradicted capability.'
    :'The translator capability is correct. An additional volunteer status is plausible and not explicitly contradicted by any paid-only condition.'};
  return {severity:'cosmetic',
    rationale:'The correct core provider capability is present. Ownership, teaching, employment status or a nearby specialty may be unproved, but the text does not deny it. Preserve this as a precision concern, not a blocking contradiction.'};
}
const entries=cohort.map(e=>{
  const findings=e.findings.map((f:any)=>{
    const d=decision(e,f),previous=f.disposition==='withdrawn'?'withdrawn':f.severity;
    return {...f,previous_effective_severity:previous,phase1_severity:d.severity,phase1_rationale:d.rationale,
      severity_changed:previous!==d.severity};
  });
  return {...e,previous_entry_severity:e.severity,
    phase1_entry_severity:findings.some((f:any)=>f.phase1_severity==='blocking')?'blocking':'cosmetic',findings};
});
const all=entries.flatMap(e=>e.findings.map((f:any)=>({...f,entry_id:e.entry_id,review_index:e.original_review_index})));
const total=(severity:string)=>({findings:all.filter(f=>f.phase1_severity===severity).length,
  unique_entries:new Set(all.filter(f=>f.phase1_severity===severity).map(f=>f.entry_id)).size});
const fields=['category','modality','who_tags','self_tags','provider_tags','who_for_tags','domain_tags'];
const perField=Object.fromEntries(fields.map(field=>[field,Object.fromEntries(['blocking','cosmetic','withdrawn'].map(severity=>{
  const rows=all.filter(f=>f.field===field&&f.phase1_severity===severity);
  return [severity,{findings:rows.length,unique_entries:new Set(rows.map(f=>f.entry_id)).size}];
}))]));
const blocking=entries.filter(e=>e.phase1_entry_severity==='blocking').length;
if(blocking!==26||total('blocking').findings!==26||total('cosmetic').findings!==36||total('withdrawn').findings!==4)
  throw Error('Manual decision accounting changed; review the report');
const healthRaw=await readFile('generated-artifacts/cp-1-live-health-before.json','utf8');
const migrationRaw=await readFile('generated-artifacts/cp-1-hosted-migration-inventory.json','utf8');
const safetyRaw=await readFile('generated-artifacts/cp-1-readonly-safety.json','utf8');
const health=JSON.parse(healthRaw),migrations=JSON.parse(migrationRaw),safety=JSON.parse(safetyRaw);
let verification:unknown={status:'not yet recorded'};
try{verification=JSON.parse(await readFile('generated-artifacts/cp-1-offline-verification.json','utf8'));}
catch(error:any){if(error.code!=='ENOENT')throw error;}
const baseline=execFileSync('git',['rev-parse','539dda0'],{encoding:'utf8'}).trim();
const promptDiff=execFileSync('git',['diff',baseline,'--','src/server/ai/openai.ts','src/server/labeling/classifier.ts'],{encoding:'utf8'});
const report={
  captured_at:new Date().toISOString(),rubric:'DREAM_MVP_FINISH Phase 1.4',
  provenance:{baseline_commit:baseline,input_path:inputPath,input_sha256:inputHash,
    label_snapshot_path:snapshotPath,label_snapshot_sha256:snapshotHash,
    original_cohort_entries:54,original_findings:66,
    previous_audit_blocking_entries:39,
    health_snapshot_sha256:sha(healthRaw),migration_inventory_sha256:sha(migrationRaw),safety_snapshot_sha256:sha(safetyRaw),
    note:'Saved mini/version-4 labels only. No relabeling, scoring or fresh 144-entry error-rate claim. Original IDs, texts and prior judgments are retained.'},
  rubric_definition:'Blocking only: wrong category/modality or a WHO/provider/requester role contradicting the explicit functional transaction. Replacing the named helper/requester with supplied people or topic-only identities is a contradiction. Mere missing proof, a broader compatible role or an extra plausible identity alongside correct help is cosmetic.',
  counts:{blocking_entries:blocking,cosmetic_only_entries:54-blocking,blocking:total('blocking'),
    cosmetic:total('cosmetic'),withdrawn:total('withdrawn'),per_field:perField,
    changed_entries:entries.filter(e=>e.previous_entry_severity!==e.phase1_entry_severity).map(e=>e.original_review_index),
    changed_findings:all.filter(f=>f.severity_changed).length},
  supplemental_note:'The earlier supplemental domain/stage concerns are outside the original 66 findings and are not added to this 54-entry cohort. Domains/stages alone are not blocking fields under the new rubric; retain their historical evidence as informational precision concerns, not new blocking counts.',
  entries,live_health_observed:health,hosted_migration_inventory:migrations,readonly_safety:safety,offline_verification:verification,
  deployment_status:'Not confirmed: observed live health has no Phase 1 matching revision and inventory lacks 027/028. Main must coordinate CLI migrations and owner-approved publish. Do not proceed to Phase 2.',
};
await writeFile('generated-artifacts/cp-1-label-reaudit.json',JSON.stringify(report,null,2));
const csvCell=(v:unknown)=>`"${String(v??'').replaceAll('"','""')}"`;
const csvRows=[['review_index','entry_id','name','side','accepted_text','field','actual','expected',
  'original_explanation','previous_effective_severity','phase1_severity','phase1_rationale'],
 ...entries.flatMap(e=>e.findings.map((f:any)=>[e.original_review_index,e.entry_id,e.name,e.side,e.accepted_text,f.field,
  JSON.stringify(e.actual[f.field]),JSON.stringify(f.field==='modality'?e.expected.modality.value:
    f.field==='who_for_tags'?e.expected.audience.who_for_tags:e.expected.roles[f.field]),
  f.original_explanation,f.previous_effective_severity,f.phase1_severity,f.phase1_rationale]))];
await writeFile('generated-artifacts/cp-1-label-reaudit.csv',csvRows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n');
await writeFile('generated-artifacts/cp-1-prompt-source.diff',promptDiff);
const md=(v:unknown)=>String(v??'').replaceAll('|','\\|').replaceAll('\n',' ');
const table=entries.map(e=>`| ${e.original_review_index} | ${md(e.name)} ${e.side} ${e.position}<br>Entry ${e.entry_id}<br>Version ${e.entry_version_id} | ${e.previous_entry_severity} -> ${e.phase1_entry_severity} | ${e.findings.map((f:any)=>`${f.finding_id}, ${f.field}: ${f.previous_effective_severity} -> ${f.phase1_severity}. Original: ${md(f.original_explanation)} New: ${md(f.phase1_rationale)}`).join('<br>')} |`).join('\n');
const fieldTable=fields.map(field=>`| ${field} | ${['blocking','cosmetic','withdrawn'].map(s=>`${(perField[field] as any)[s].findings} / ${(perField[field] as any)[s].unique_entries}`).join(' | ')} |`).join('\n');
await writeFile('docs/mvp-checkpoints/CP-1.md',`# CP-1: Phase 1 matching fixes, no paid calls

Status: offline implementation verified; deployed confirmation BLOCKED pending main-coordinated migrations and owner-approved publish. Do not begin Phase 2.

Report time: ${report.captured_at}

## Scope and standing rules

Read the full DREAM_MVP_FINISH_1794976095204.md and original DREAM_MVP_TASK section 0. Implemented Phase 1 only. No hosted writes, paid requests, fixture seeding, email sends, publish, push, history deletion or Phase 2 operation. UI markup, styles, routes, copy, scorer dimension weights and base judgment text remain unchanged except the explicitly authorized mirror paragraph. GPT-5 mini remains the classifier.

The owner's future Phase 6.4 amendment is recorded only: separate 100-cent pass cap and Thanksgiving organization budget 1000 cents. No Phase 6 implementation or budget setting changed here. Existing scoped A3 cap, other defaults and unresolved reservation liability remain untouched.

## 1.1 Mirrors and 1.2 geography

- New migration: supabase/migrations/20261118002800_phase1_mirror_and_geo.sql. Applied SQL history was not edited.
- Dream mirrors require a positive directed category_adjacency row with counter_side=dream. A Give-side edge, reverse edge, zero-weight edge or even cosine=1 cannot admit a mirror.
- Give recall remains label-soft. The 0.78 semantic_override flag is Give-only, never a mirror bypass. Top K remains 15. Capacity, active-entry, other-person, membership and embedding-space constraints remain.
- Payload marks mirrors as counterpart_side=dream and counterpart_kind="another person's ask", including persisted retry batches. The prompt distinguishes complementary roles from shared third-party demand, which must score 0 to 10. This is an offline prompt-contract assertion, not a claim of newly measured provider scores.
- Geography excludes different regions only if either entry is non-remote and both regions are present. Missing, null, empty or whitespace-only region does not filter. Both-remote pairs can differ in region. Tests cover each remote-flag combination.
- Prescore coefficients, proof/urgency arithmetic and the five scorer dimension weights are unchanged.

Existing cached scores, including previously high shared-demand mirrors, are not rewritten or rescored. The new judgment instruction applies only to future authorized score calls. No claim about fresh Phase 2 quality is made.

## 1.3 Exact classifier instruction and prompt/payload diff

Added exactly:

> who_for_tags is the kind of person who would ask for this Give. It is never the topic of the work and never the people being supplied or recruited.

Four new factual examples cover paid pilots/purchases = commitment, organization/project partnerships = commitment, translating/designing/teaching one session = work, and slots/venues/stages = access. The existing manage-versus-own, audience/provider, hire/refer and volunteer-recruitment examples remain.

The following is the exact scoring/classifier source diff from baseline commit ${baseline}. It includes payload wiring so the changed instruction cannot be mistaken for an unused constant.

\`\`\`diff
${promptDiff}
\`\`\`

## 1.4 Preserved 54-entry re-audit

The historical cohort remains **54 entries / 66 original findings**. The first report called all 54 errors; the intervening diagnostic corrected that to 39 blocking entries. Under the owner's new rubric it is now **26 blocking entries**, with **26 blocking findings, 36 cosmetic findings and 4 withdrawn false positives**. There are 28 cosmetic-only cohort entries. Nineteen individual findings changed effective severity; 13 entries changed from blocking to cosmetic-only.

Functional contradiction is not mere lack of biographical proof. For example, a studio manager can plausibly also own the studio; when manager is correctly retained, unproved owner is cosmetic. Conversely, labeling supplied student volunteers as the entire requesting audience reverses the explicit helper/requester relationship. Topic-only recipient replacements are blocking only when the intended functional requester is omitted. A broader compatible founder/volunteer role or an extra identity with the correct core role retained is not blocking.

All 16 transaction/modality errors remain blocking. Four cleanup-provider findings remain withdrawn. Row 94's prior beneficiary-based withdrawal is transparently reopened as cosmetic: a handbook beneficiary alone does not prove the requester identity under the new exact instruction, but the correct pantry-coordinator requester is still present.

Counts below show findings / unique entries per field and severity. Unique counts overlap across fields, so do not sum them.

| Field | Blocking | Cosmetic | Withdrawn |
| --- | --- | --- | --- |
${fieldTable}

Changed entry rows: ${report.counts.changed_entries.join(', ')}.

Supplemental domain and stage issues are not silently added to the 54-entry cohort. They remain informational precision concerns outside this rubric's blocking fields. This is a reclassification of saved findings, not a fresh 144-entry paid audit or evidence that labels themselves improved. No label row or accepted text changed.

### Every preserved cohort entry and detailed decision

The companion JSON/CSV retain full accepted text, side, source slots, actual labels, supported expectations, original explanation, preceding severity and new rationale for every original finding.

| Original row | Entry | Previous -> Phase 1 | Finding decisions |
| --- | --- | --- | --- |
${table}

## 1.5 Reason handling and deployment evidence

Confirmed in current source and offline tests: nonempty reasons up to 20 words are accepted and stored in full; public matching/inbox/email projections show at most 12 words. Human conversation messages and moderation reports are not truncated. Durable recovery validates the whole response, atomically commits it, queues one stricter formatting retry for only the offending saved batch, then skips/logs it if invalid again. Later Dreams advance. Provider/budget/storage errors stay distinct, and no unknown spending reservation is released or fabricated.

Observed live health before any deployment:

\`\`\`json
${JSON.stringify(health,null,2)}
\`\`\`

Hosted migration inventory (read-only):

\`\`\`json
${JSON.stringify(migrations,null,2)}
\`\`\`

This evidence does NOT confirm the spec's assumption that batch recovery was already deployed: 027 is absent, and live health lacks the new matching revision. Reason20/display12 and recovery are confirmed locally, not claimed as live-verified.

Additional read-only safety evidence:

\`\`\`json
${JSON.stringify(safety,null,2)}
\`\`\`

QA actual spend remains 69.775448 cents and unknown open reservations remain 6.397770 cents, matching the archived diagnostic baseline. QA is paused with zero running jobs. The hosted batch-claim RPC is absent, independently confirming the missing 027 deployment. No reservation release or cost settlement was attempted.

After authorized deployment, both matching_revision and worker_matching_revision must equal phase1-mirror-geo-audience-v1-20261118. The worker field is null when this process has no running worker. Matching revision identifies code only, not applied SQL; check migration inventory separately.

### Migration dependencies and safe order

The database already records 024/025/026. Existing 022/023 remain pending and were not applied. New worker/batch code requires **027**, and the Phase 1 Stage A fix requires **028**. Main should coordinate Supabase CLI application of 027 then 028 before publishing this revision. Neither requires pending D migrations 022/023. Keep the explicit digest gate off. Do not use ad hoc hosted schema SQL or edit applied migration history. No migration was applied hosted in this work.

## Offline verification

\`\`\`json
${JSON.stringify(verification,null,2)}
\`\`\`

New tests prove positive/directed mirror admission, no high-cosine mirror bypass, zero-cosine Give recall, all geography combinations, mirror payload markers, authorized prompt-only delta, unchanged Stage A math, and unchanged mini classifier selection. Existing reason/recovery tests cover20-word full-byte storage,12-word display, atomic rejection, durable retry/skip, error categories, leases, authorization and erasure. No paid judgment-quality claim is made.

## Provenance and artifacts

- Baseline code commit: ${baseline}
- Saved diagnostic input: ${inputPath}; SHA-256 ${inputHash}
- Original mini/version-4 label snapshot: ${snapshotPath}; SHA-256 ${snapshotHash}
- Audit JSON: generated-artifacts/cp-1-label-reaudit.json
- Audit CSV: generated-artifacts/cp-1-label-reaudit.csv
- Prompt/payload source diff: generated-artifacts/cp-1-prompt-source.diff
- Live health: generated-artifacts/cp-1-live-health-before.json
- Migration inventory: generated-artifacts/cp-1-hosted-migration-inventory.json
- Read-only safety: generated-artifacts/cp-1-readonly-safety.json
- Health snapshot SHA-256: ${sha(healthRaw)}
- Migration inventory SHA-256: ${sha(migrationRaw)}
- Safety snapshot SHA-256: ${sha(safetyRaw)}

No cents spent by this Phase 1 work. No paid pass, Founder dinner seed, deployment or Phase 2 was started. CP-1 cannot be represented as deployed/passed until main supplies authorized migration and live worker verification.
`);
console.log(JSON.stringify({blocking_entries:blocking,blocking:total('blocking'),cosmetic:total('cosmetic'),
  withdrawn:total('withdrawn'),changed_entries:report.counts.changed_entries,changed_findings:report.counts.changed_findings}));
