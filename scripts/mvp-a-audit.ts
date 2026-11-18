// Read-only checkpoint evidence. No provider imports or hosted writes.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {hostedQuery} from './hosted-query.js';
const scope='6a46bae6-f99c-4ae2-a6c2-3fece8e824d9';
const org='536a2929-8fc5-4d58-a0ab-147359fb69f6';
const reviewedHash='351e8911ad99ea4d3a267e017dd36c09e8d9e159d65b2ed68a88616b6fad28ae';
const raw=await readFile('generated-artifacts/cp-a-label-audit.json','utf8');
if(createHash('sha256').update(raw).digest('hex')!==reviewedHash)throw Error('Semantic review belongs to a different snapshot; re-review before asserting results');
const labels=JSON.parse(raw) as Array<Record<string,any>>;
if(labels.length!==144||labels.some(r=>r.labeler!=='gpt-5-mini-2025-08-07'||r.label_version!==4))throw Error('Expected 144 current mini/version-4 labels');
const liveVersions=await hostedQuery(`select id,current_version_id from entries where scope_id='${scope}' and state='active'`);
const currentVersions=new Map(liveVersions.map(r=>[r.id,r.current_version_id]));
if(liveVersions.length!==144||labels.some(r=>currentVersions.get(r.id)!==r.entry_version_id))throw Error('Hosted entry versions changed after the reviewed snapshot');
type Finding={dimension:'role'|'audience'|'modality';field:string;explanation:string};
const findings=new Map<number,Finding[]>();
function add(rows:number[],dimension:Finding['dimension'],field:string,explanation:string){
  for(const n of rows)findings.set(n,[...(findings.get(n)??[]),{dimension,field,explanation}]);
}
// Human semantic review of every WHAT, WHO, SELF, PROOF and person/modality
// output in this hash-pinned snapshot. These are not string-matching heuristics.
add([5,108,114,124],'role','provider_tags','The giver coordinates student volunteers; coastal-cleanup organizer is the recipient WHO, not supported giver identity.');
add([12,22,41,54,143],'role','provider_tags','Managing a ceramics studio does not establish art-studio ownership.');
add([12],'role','provider_tags','Ceramics instructor is the recipient WHO; managing/providing a workshop slot does not establish that the giver teaches ceramics.');
add([15],'role','self_tags','Coastal-cleanup organizer does not establish the added community-gardener identity.');
add([16,28,77],'role','provider_tags','Past pricing of design projects supports pricing advisor, not the recipient freelance-designer/freelancer identity.');
add([19,38,51],'role','who_tags','A request for a Spanish translator does not establish an unpaid/volunteer arrangement; added bilingual-volunteer is unsupported.');
add([48,65,83,94],'role','provider_tags','Bilingual/community translation experience does not establish that the giver volunteers.');
add([27],'role','who_tags','Explicit helper WHO is volunteer coordinator; replacing that responsibility with volunteer loses the stated coordinating role.');
add([134],'role','who_tags','Explicit helper WHO is volunteer coordinator; student alone is not the stated functional helper role.');
add([40,142],'role','provider_tags','Museum educator and introductions do not establish the added event-organizer identity.');
add([59],'role','provider_tags','Offering pricing answers about a prototype proposal does not establish a prototype-review offer or reviewer identity.');
add([64],'role','provider_tags','Growing a data consultancy does not establish the added specific data-scientist profession.');
add([82],'role','provider_tags','Growing a design consultancy does not establish the added freelance-designer employment status.');
add([89],'role','provider_tags','Reviewing an audio-guide prototype does not establish an audio-producer profession.');
add([106,112],'role','provider_tags','Student founder is the recipient WHO, not established by the giver having run student usability tests.');
add([126],'role','provider_tags','Pricing questions about an accessibility-audit proposal do not establish accessibility-specialist or freelance-designer identities.');
add([5,108,114,124],'audience','who_for_tags','Expected coastal-cleanup organizer from WHO; student volunteers are the resource being recruited, not its recipient.');
add([12],'audience','who_for_tags','Expected ceramics instructor from WHO; beginner runner/student are unsupported substitute audiences.');
add([35,70,131],'audience','who_for_tags','Expected documentary filmmaker from WHO; film topics do not establish community-gardener/nonprofit-founder recipients.');
add([54],'audience','who_for_tags','Beginner pottery does not establish the added beginner-runner audience.');
add([94],'audience','who_for_tags','A volunteer handbook does not make the recipient WHO (food-pantry coordinator) a volunteer.');
add([96],'audience','who_for_tags','A volunteer-portal design contract does not establish the added volunteer-coordinator audience beyond the stated nonprofit founder.');
add([101,138],'audience','who_for_tags','WHO says student; a SQL lesson does not establish the added beginner-analyst specialization.');
add([112],'audience','who_for_tags','Expected student founder from WHO; advisor/educator are unsupported substitute audiences.');
add([120,142],'audience','who_for_tags','The intended recipient is an education founder; visitor demographics do not establish a bilingual-volunteer recipient.');
add([132],'audience','who_for_tags','A scholarship-access founder is not thereby a scholarship advisor.');
add([137],'audience','who_for_tags','Expected language-learning founder; educator/student audiences are not supplied by WHAT or WHO.');
add([3,73],'modality','modality','A paid-pilot purchase is commitment (buy), not money (investment/grant/sponsorship).');
add([4,90,107,113],'modality','modality','The offered transaction is partnering with a reading club: commitment, not access merely because seats are mentioned.');
add([19],'modality','modality','Translating a poster is a work deliverable, not a conversation.');
add([38],'modality','modality','Translating a welcome sheet is a work deliverable, not an introduction.');
add([45,62,80,91],'modality','modality','Teaching one SQL session is work under the approved definitions, not conversation.');
add([63,81,92,115],'modality','modality','Partnering on a documentary is commitment under the approved definitions, not ongoing mentoring/meetings.');
const perEntry=labels.map((r,i)=>({
  review_index:i+1,entry_id:r.id,entry_version_id:r.entry_version_id,name:r.display_name,
  side:r.side,position:r.position,what:r.accepted_text,who:r.slots.who?.value??'',
  self:r.slots.self?.value??'',proof:r.slots.proof?.value??'',
  observed:{who_tags:r.who_tags,self_tags:r.self_tags,provider_tags:r.provider_tags,
    who_for_tags:r.who_for_tags,modality:r.modality},
  reviewed:true,findings:findings.get(i+1)??[],
}));
const dimensions=['role','audience','modality'] as const;
const counts=Object.fromEntries(dimensions.map(d=>[d,perEntry.filter(r=>r.findings.some(f=>f.dimension===d)).length]));
const failed=perEntry.filter(r=>r.findings.length);
const [inventory]=await hostedQuery(`select
 (select count(*) from entries where scope_id='${scope}' and state='active') active_entries,
 (select count(distinct person_id) from entries where scope_id='${scope}' and state='active') people,
 (select count(*) from entries e join entry_labels l on l.entry_version_id=e.current_version_id
  where e.scope_id='${scope}' and e.state='active' and l.label_version=4 and l.labeler='gpt-5-mini-2025-08-07') current_mini_labels,
 (select count(*) from entries e cross join lateral candidate_gives(e.current_version_id,15) c
  where e.scope_id='${scope}' and e.state='active' and e.side='dream') final_candidates,
 (select count(*) from scoring_jobs where scope_id='${scope}' and status='running') running_jobs,
 (select matching_paused from scopes where id='${scope}') matching_paused`);
const [scoreEvidence]=await hostedQuery(`with eligible as (
 select s.*,d.person_id dp,g.person_id gp from match_scores s
 join entries d on d.current_version_id=s.dream_version_id and d.state='active'
 join entries g on g.current_version_id=s.give_version_id and g.state='active'
 join entry_labels gl on gl.entry_version_id=g.current_version_id
 where s.scope_id='${scope}' and s.status='current' and s.scorer_version=1
 and s.llm_score is not null and (gl.capacity_n is null or g.capacity_used<gl.capacity_n)
), pairs as (
 select least(dp,gp) a,greatest(dp,gp) b,
 coalesce(max(llm_score) filter(where dp<gp),0) ab,
 coalesce(max(llm_score) filter(where dp>gp),0) ba
 from eligible group by least(dp,gp),greatest(dp,gp)
), ranked as (
 select *,ab>=50 and ba>=50 reciprocal,
 greatest(ab,ba)+case when ab>=50 and ba>=50 then 8 else 0 end headline from pairs
)
select (select count(*) from eligible) scored_directed_candidates,
 (select count(distinct dream_version_id) from eligible) dreams_with_saved_scores,
 (select count(*) from match_scores s join entries d on d.current_version_id=s.dream_version_id
 join entries g on g.current_version_id=s.give_version_id where s.scope_id='${scope}'
 and s.status='current' and s.llm_score is null) prescore_only_candidates,
 count(*) pairs,count(*) filter(where headline>=50) pairs_50,
 count(*) filter(where headline>=60) pairs_60,count(*) filter(where headline>=75) pairs_75,
 count(*) filter(where reciprocal) reciprocal_pairs,
 (select count(distinct person) from (select a person from ranked where headline>=50
 union select b from ranked where headline>=50) p) people_in_50_pairs
 from ranked`);
const [budget]=await hostedQuery(`select
 coalesce(sum(l.cents) filter(where not l.reservation),0) organization_actual_cents,
 coalesce(sum(l.cents) filter(where l.reservation and r.reservation_id is null),0) unresolved_cents,
 coalesce(sum(l.cents) filter(where not l.reservation and l.created_at>='2026-11-17T14:31:50.227841Z'),0) pass_actual_cents,
 coalesce(sum(l.cents) filter(where not l.reservation and l.created_at>='2026-11-18T00:45:00Z'),0) resume_actual_cents,
 count(*) filter(where not l.reservation and l.created_at>='2026-11-18T00:45:00Z' and l.kind='label') resume_label_calls,
 count(*) filter(where not l.reservation and l.created_at>='2026-11-18T00:45:00Z' and l.kind='score') resume_score_calls
 from ai_spend_ledger l left join ai_spend_resolutions r on r.reservation_id=l.id
 where l.organization_id='${org}'`);
const structural=labels.flatMap((r,i)=>{
 const issues:string[]=[];
 if(r.side==='dream'&&(r.provider_tags.length||r.who_for_tags.length))issues.push('Opposite-side fields populated');
 if(r.side==='give'&&(r.who_tags.length||r.self_tags.length))issues.push('Opposite-side fields populated');
 if(r.side==='dream'&&r.proof_strength!==null)issues.push('Dream proof must be null');
 if(r.side==='give'&&(!Number.isInteger(r.proof_strength)||r.proof_strength<0||r.proof_strength>3))issues.push('Give proof range');
 for(const field of r.side==='dream'?['who_tags','self_tags']:['provider_tags','who_for_tags'])if(!r[field].length)issues.push(`Empty ${field}`);
 return issues.map(issue=>({review_index:i+1,issue}));
});
const terms=await hostedQuery('select id,kind from taxonomy_terms');
const kinds=new Map(terms.map(r=>[r.id,r.kind]));
for(const [i,r] of labels.entries())for(const field of ['who_tags','self_tags','provider_tags','who_for_tags','domain_tags','stage_tags']){
 const allowed=field==='domain_tags'?['domain']:field==='stage_tags'?['stage']:['role','stage'];
 for(const tag of r[field])if(!allowed.includes(kinds.get(tag)??'unknown'))structural.push({review_index:i+1,issue:`Unknown or wrong-kind ${field} tag: ${tag}`});
}
const [candidateSafety]=await hostedQuery(`with candidates as (
 select d.id dream,d.person_id dream_person,dl.remote_ok dream_remote,dl.geo dream_geo,
 c.*,g.person_id,g.state,g.capacity_used,gl.capacity_n,gl.remote_ok,gl.geo
 from entries d join entry_labels dl on dl.entry_version_id=d.current_version_id
 cross join lateral candidate_gives(d.current_version_id,15) c
 join entries g on g.current_version_id=c.give_version_id
 join entry_labels gl on gl.entry_version_id=g.current_version_id
 where d.scope_id='${scope}' and d.side='dream' and d.state='active'
)
select count(*) candidates,count(*) filter(where dream_person=person_id) same_person,
 count(*) filter(where state<>'active') inactive,
 count(*) filter(where capacity_n is not null and capacity_used>=capacity_n) full_capacity,
 count(*) filter(where not ((dream_remote and remote_ok) or
  (nullif(dream_geo->>'region','') is not null and dream_geo->>'region'=geo->>'region'))) geo_mismatch,
 (select coalesce(max(n),0) from (select count(*) n from candidates group by dream) a) max_k,
 (select count(*) from entries d where d.scope_id='${scope}' and d.side='dream' and d.state='active'
 and not exists(select 1 from candidates c where c.dream=d.id)) zero_candidate_dreams
 from candidates`);
const report={
 reviewed_snapshot_sha256:reviewedHash,captured_at:new Date().toISOString(),
 rubric:'Every entry was manually reviewed against WHAT/WHO/SELF/PROOF. Role includes Dream helper/self and Give provider; audience means Give recipient. Supported broader aliases are allowed, unsupported narrower professions/status and provider-recipient swaps are errors. Modality follows the existing seven definitions. Counts are entry-level per dimension; union deduplicates overlaps. Domains/stages are supplemental, not folded into the requested three-field rate.',
 inventory,semantic:{denominator:144,counts,unique_error_entries:failed.length,threshold_fewer_than_10:failed.length<10,
  per_entry:perEntry},
 supplemental:[
  {rows:[35,63],field:'domain_tags',issue:'Compliance is not established by community composting.'},
  {rows:[70],field:'domain_tags',issue:'Seed libraries are not seed funding.'},
  {rows:[92],field:'domain_tags',issue:'A seed-library documentary does not establish oral history.'},
  {rows:[49,93],field:'stage_tags',issue:'Seeking a seed-investor introduction does not establish current company lifecycle stage.'},
 ],
 structural_issues:structural,candidateSafety,scoreEvidence,budget,
 score_caveat:'Partial, read-only reconstruction from saved current llm_score values only. No prescore fallback, no pair-table publication, and no assertion that all 72 Dream lists finished.',
 state:JSON.parse(await readFile('generated-artifacts/cp-a-pass-1.json','utf8')),
};
await writeFile('generated-artifacts/cp-a-final-audit.json',JSON.stringify(report,null,2));
await writeFile('generated-artifacts/cp-a-semantic-errors.md',[
 '# A3 semantic review: all 144 entries',`Snapshot SHA-256: ${reviewedHash}`,
 `Role ${counts.role}/144; audience ${counts.audience}/144; modality ${counts.modality}/144; unique erroneous entries ${failed.length}/144.`,
 'All 144 input records and explicit reviewed/pass/finding dispositions are in cp-a-final-audit.json.',
 '| Row | Entry | Field | Remaining error |','|---|---|---|---|',
 ...failed.flatMap(r=>r.findings.map(f=>`| ${r.review_index} | ${r.name}, ${r.side} ${r.position}, ${r.entry_id} | ${f.field} | ${f.explanation} |`)),
].join('\n')+'\n');
console.log(JSON.stringify({inventory,candidateSafety,semantic_counts:counts,unique_error_entries:failed.length,
 structural_issues:structural.length,scoreEvidence,budget},null,2));
