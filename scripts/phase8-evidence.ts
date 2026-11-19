// Read-only, sanitized checkpoint evidence. No provider calls or credential output.
import {writeFile,mkdir} from 'node:fs/promises';
import {hostedQuery} from './hosted-query.js';
async function main(){
  const result=await hostedQuery(`select jsonb_build_object(
    'captured_at',now(),
    'real_trial',jsonb_build_object(
      'completed',(select count(*) from scope_memberships where scope_id='abdea111-90e6-4cdf-871a-88ecd67d39b7' and left_at is null and onboarding_completed_at is not null),
      'active_dreams',(select count(*) from entries where scope_id='abdea111-90e6-4cdf-871a-88ecd67d39b7' and state='active' and side='dream'),
      'active_gives',(select count(*) from entries where scope_id='abdea111-90e6-4cdf-871a-88ecd67d39b7' and state='active' and side='give'),
      'jobs',(select jsonb_object_agg(status,n) from(select status,count(*) n from scoring_jobs where scope_id='abdea111-90e6-4cdf-871a-88ecd67d39b7' group by status) x),
      'actual_cents',(select coalesce(sum(cents),0) from ai_spend_ledger where scope_id='abdea111-90e6-4cdf-871a-88ecd67d39b7' and not reservation)),
    'founder_pairs',(select jsonb_build_object('total',count(*),'at50',count(*) filter(where headline_score>=50),
      'at60',count(*) filter(where headline_score>=60),'at75',count(*) filter(where headline_score>=75),
      'reciprocal',count(*) filter(where reciprocal)) from pair_scores where scope_id=(select scope_id from matches where id='7d7701fe-f981-4838-b1f6-56883a6068c8')),
    'qa_conversation',(select jsonb_build_object('id',c.id,'match_id',c.match_id,'last_message_at',c.last_message_at,
      'messages',(select coalesce(jsonb_agg(jsonb_build_object('id',cm.id,'text',cm.body,'created_at',cm.created_at) order by cm.created_at,cm.id),'[]') from conversation_messages cm where cm.conversation_id=c.id),
      'notifications',(select coalesce(jsonb_agg(jsonb_build_object('id',n.id,'sent_at',n.sent_at,'message_id',n.message_id,'outbox_id',n.outbox_id)),'[]') from notification_log n where n.conversation_id=c.id),
      'message_log',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'email_type',l.email_type,'status',l.status,'provider_id',l.provider_id,'attempts',l.attempts,'last_event_at',l.last_event_at)),'[]') from message_log l where l.match_id=c.match_id))
      from conversations c where c.match_id='7d7701fe-f981-4838-b1f6-56883a6068c8'),
    'spend',(select jsonb_build_object('actual_cents',coalesce(sum(l.cents) filter(where not l.reservation),0),
      'unresolved_cents',coalesce(sum(l.cents) filter(where l.reservation and r.reservation_id is null),0),
      'actual_before_finish_paid_pass',coalesce(sum(l.cents) filter(where not l.reservation and l.created_at<
        (select min(started_at) from qa_paid_passes where campaign='founder-dinner-cp2-2026-11-18')),0),
      'actual_since_finish_paid_pass',coalesce(sum(l.cents) filter(where not l.reservation and l.created_at>=
        (select min(started_at) from qa_paid_passes where campaign='founder-dinner-cp2-2026-11-18')),0))
      from ai_spend_ledger l left join ai_spend_resolutions r on r.reservation_id=l.id),
    'publications',(select coalesce(jsonb_agg(tablename),'[]') from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename in('conversations','conversation_messages','conversation_reads')),
    'paid_passes',(select coalesce(jsonb_agg(jsonb_build_object('campaign',campaign,'started_at',started_at,'closed',closed_at is not null)),'[]') from qa_paid_passes)
  ) evidence`);
  await mkdir('generated-artifacts',{recursive:true});
  await writeFile('generated-artifacts/phase8-evidence.json',JSON.stringify(result[0]?.evidence??result,null,2));
  console.log(JSON.stringify(result[0]?.evidence??result,null,2));
}
main().catch(()=>{console.error('Evidence query failed; no data changed.');process.exitCode=1;});
