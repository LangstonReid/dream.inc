import {hostedQuery} from './hosted-query.js';
import {readFile} from 'node:fs/promises';

async function main(){
let passStart:string|undefined;
try{const s=JSON.parse(await readFile('generated-artifacts/qa-classifier-pass.json','utf8'));passStart=new Date(s.startedAt).toISOString();}
catch(error:any){if(error.code!=='ENOENT')throw error;}
const sql = `
with qa as (
 select id from scopes where organization_id='536a2929-8fc5-4d58-a0ab-147359fb69f6'
 and labels->>'fixture'='dream-qa-v1'
), versions as (
 select v.id, e.current_version_id=v.id as current
 from entry_versions v join entries e on e.id=v.entry_id where e.scope_id in (select id from qa)
), enriched_pairs as (
 select p.*,a.display_name as person_a_name,b.display_name as person_b_name
 from pair_scores p join people a on a.id=p.person_a join people b on b.id=p.person_b
 where p.scope_id in (select id from qa)
), ranked_pairs as (
 select p.* from enriched_pairs p where p.status not in('stale','withdrawn')
 and exists(select 1 from match_scores ms
  join entries d on d.current_version_id=ms.dream_version_id
  join entries g on g.current_version_id=ms.give_version_id
  where ms.id in(p.best_ab_score_id,p.best_ba_score_id) and ms.status='current'
  and ms.llm_score is not null and ms.reason is distinct from 'stub')
), selected_pairs as (
 select 'top' as selection,t.* from (
  select * from ranked_pairs order by headline_score desc,person_a,person_b limit 10) t
 union all
 select 'floor' as selection,t.* from (
  select * from ranked_pairs where headline_score>=50 order by headline_score,person_a,person_b limit 5) t
), random_entries as (
 select e.side,v.accepted_text,l.category,l.modality,l.domain_tags,l.who_tags,l.provider_tags,
 l.who_for_tags,l.self_tags,l.tags_raw,l.proof_strength,l.labeler,l.label_version
 from entries e join entry_versions v on v.id=e.current_version_id
 join entry_labels l on l.entry_version_id=v.id
 where e.scope_id in (select id from qa) and e.state<>'deleted' order by random() limit 10
)
select jsonb_build_object(
 'captured_at',now(),
 'conversion',(select jsonb_build_object('total',count(*),'converted',count(*) filter(where
  exists(select 1 from entry_labels l where l.entry_version_id=v.id and l.labeler='gpt-5-nano-2025-08-07')
  and (select count(*) from entry_embeddings b where b.entry_version_id=v.id and b.embedding_space='openai-te3s-1536')=2))
  from versions v where v.current),
 'provider_state',(select to_jsonb(s) - 'lease' from matching_provider_state s where singleton),
 'embeddings',(select jsonb_agg(t) from (
  select b.embedding_space,count(*) as all_versions,count(*) filter(where v.current) as current_versions
  from entry_embeddings b join versions v on v.id=b.entry_version_id group by b.embedding_space) t),
 'labels',(select jsonb_agg(t) from (
  select l.labeler,count(*) as all_versions,count(*) filter(where v.current) as current_versions
  from entry_labels l join versions v on v.id=l.entry_version_id group by l.labeler) t),
 'jobs',(select jsonb_build_object(
  'queued',count(*) filter(where status='queued'),'running',count(*) filter(where status='running'),
  'done',count(*) filter(where status='done'),'failed',count(*) filter(where status='failed'))
  from scoring_jobs where scope_id in (select id from qa)),
 'job_errors',(select jsonb_agg(t) from (
  select status,error,count(*) from scoring_jobs where scope_id in (select id from qa) and error is not null group by status,error) t),
 'failed_jobs',(select jsonb_agg(t) from (
  select id,kind,attempts,error from scoring_jobs where scope_id in (select id from qa) and status='failed') t),
 'ledger',(select jsonb_agg(t) from (
  select kind,model,count(*) as actual_rows,sum(tokens_in) as tokens_in,sum(tokens_out) as tokens_out,sum(cents) as actual_cents
  from ai_spend_ledger where organization_id='536a2929-8fc5-4d58-a0ab-147359fb69f6' and not reservation group by kind,model) t),
 'pass_started_at',${passStart?`'${passStart}'::timestamptz`:'null'},
 'pass_spend',(select jsonb_agg(t) from (
  select kind,sum(cents) as actual_cents,count(*) as actual_rows
  from ai_spend_ledger where organization_id='536a2929-8fc5-4d58-a0ab-147359fb69f6'
  and not reservation and ${passStart?`created_at>='${passStart}'::timestamptz`:'false'} group by kind) t),
 'taxonomy_candidates',(select jsonb_agg(t order by t.occurrences desc,t.term) from (
  select c.term,c.kind,c.occurrences,c.first_seen,c.last_seen
  from taxonomy_candidates c where exists(select 1 from unnest(c.example_version_ids) as x(version_id)
   join versions v on v.id=x.version_id)) t),
 'budget',(select jsonb_build_object('budget_cents',o.ai_budget_cents,
  'actual_cents',coalesce(t.actual_cents,0),'open_reservation_cents',coalesce(t.reserved_cents,0),
  'remaining_cents',o.ai_budget_cents-coalesce(t.actual_cents,0)-coalesce(t.reserved_cents,0))
  from organizations o left join matching_budget_totals t on t.organization_id=o.id
  where o.id='536a2929-8fc5-4d58-a0ab-147359fb69f6'),
 'pair_scores_count',(select count(*) from pair_scores where scope_id in (select id from qa)),
 'pair_counts',(select jsonb_build_object('total',count(*),
  'at_50_plus',count(*) filter(where headline_score>=50),
  'at_60_plus',count(*) filter(where headline_score>=60),
  'at_75_plus',count(*) filter(where headline_score>=75),
  'reciprocal',count(*) filter(where reciprocal),
  'stale',count(*) filter(where status='stale'),
  'withdrawn',count(*) filter(where status='withdrawn')) from enriched_pairs),
 'ranked_pair_counts',(select jsonb_build_object('total',count(*),
  'at_50_plus',count(*) filter(where headline_score>=50),'at_60_plus',count(*) filter(where headline_score>=60),
  'at_75_plus',count(*) filter(where headline_score>=75),'reciprocal',count(*) filter(where reciprocal))
  from ranked_pairs),
 'selected_pairs',(select jsonb_agg(jsonb_build_object(
  'selection',p.selection,
  'person_a',p.person_a_name,'person_b',p.person_b_name,'headline_score',p.headline_score,
  'status',p.status,'reciprocal',p.reciprocal,
  'directions',(select jsonb_agg(jsonb_build_object(
    'dreamer',dp.display_name,'giver',gp.display_name,
    'dream',dv.accepted_text,'give',gv.accepted_text,'score',ms.llm_score,
    'dream_category',dl.category,'give_category',gl.category,'dims',ms.dims,
    'dream_current',de.current_version_id=dv.id,'give_current',ge.current_version_id=gv.id,
    'dream_labeler',dl.labeler,'give_labeler',gl.labeler,
    'prescore',ms.prescore,'reason',ms.reason,'score_status',ms.status) order by ms.llm_score desc nulls last,ms.id)
    from match_scores ms join entry_versions dv on dv.id=ms.dream_version_id
    join entries de on de.id=dv.entry_id join people dp on dp.id=de.person_id
    join entry_versions gv on gv.id=ms.give_version_id
    join entries ge on ge.id=gv.entry_id join people gp on gp.id=ge.person_id
    join entry_labels dl on dl.entry_version_id=dv.id
    join entry_labels gl on gl.entry_version_id=gv.id
    where ms.id in(p.best_ab_score_id,p.best_ba_score_id))
 ) order by p.selection,case when p.selection='floor' then p.headline_score else -p.headline_score end,p.person_a,p.person_b) from selected_pairs p),
 'random_labels',(select jsonb_agg(t) from random_entries t)
) as report;`;

const rows=await hostedQuery(sql);console.log(JSON.stringify(rows[0]?.report??{},null,2));
}
main().catch(()=>{console.error('QA report failed; no secrets or upstream error bodies logged.');process.exitCode=1;});
