import { hostedQuery } from './hosted-query.js';
import { providerMode } from '../src/server/config.js';
import { entryForJob, recomputePairs } from '../src/server/data/matching.js';
import { hydrateVersion } from '../src/server/data/hydration.js';
import { scoreDream } from '../src/server/matching/pipeline.js';
import { resumeScoreBatches } from '../src/server/matching/score-batches.js';

const scope = '3f94f17b-9a6b-44b0-a00a-501b710477a6';
const missing = `from entries i left join entry_labels l on l.entry_version_id=i.current_version_id
 where i.scope_id='${scope}' and i.state='active' and l.entry_version_id is null`;

async function audit() {
  return (await hostedQuery(`select
   (select count(*) from entries where scope_id='${scope}' and state='active') entries,
   (select count(*) ${missing}) missing,
   (select count(*) from entries e join entry_embeddings b on b.entry_version_id=e.current_version_id
       where e.scope_id='${scope}' and e.state='active' and b.embedding_space='openai-te3s-1536') embeddings,
   (select count(distinct dream_version_id) from match_scores where scope_id='${scope}' and status='current' and llm_score is not null) scored_dreams,
   (select count(*) from match_scores where scope_id='${scope}' and status='current' and llm_score is not null) scored_tuples,
   (select jsonb_build_object('total',count(*),'at50',count(*) filter(where headline_score>=50),'at60',count(*) filter(where headline_score>=60),
     'at75',count(*) filter(where headline_score>=75),'reciprocal',count(*) filter(where reciprocal))
       from pair_scores where scope_id='${scope}' and status in ('new','seen')) pairs,
   (select count(*) from membership_confirmation_outbox where scope_id='${scope}') confirmation_outbox,
   (select count(*) from notification_outbox n join matches m on n.match_id=m.id where m.scope_id='${scope}') notification_outbox,
   (select jsonb_object_agg(kind,cents) from (select l.kind,sum(l.cents) cents from ai_spend_ledger l
      join cohabs_resident_recovery_passes p on p.scope_id=l.scope_id
      where l.scope_id='${scope}' and not l.reservation and l.created_at>=p.started_at group by l.kind) b) spend_by_kind,
   (select coalesce(sum(l.cents),0) from ai_spend_ledger l left join ai_spend_resolutions r on r.reservation_id=l.id
      where l.scope_id='${scope}' and l.reservation and r.reservation_id is null) open_cents`))[0];
}

async function limited<T>(work:T[], phase:string, perform:(value:T)=>Promise<void>){
  for(let n=0;n<work.length;n+=3) {
    const results=await Promise.allSettled(work.slice(n,n+3).map(perform));
    const error=results.find(r=>r.status==='rejected');
    if(error?.status==='rejected')throw error.reason;
    console.log(`${phase}: ${Math.min(n+3,work.length)}/${work.length}`);
  }
}

async function main(){
  const before=await audit();
  console.log('Before:',JSON.stringify(before));
  if(process.argv[2]!=='--confirm-recover-17')return;
  if(providerMode()!=='openai')throw Error('Expected the configured direct provider');
  const targets=await hostedQuery(`select i.id,i.current_version_id,i.side ${missing} order by i.id`);
  if(targets.length!==17||targets.some(t=>t.side!=='dream'))throw Error('Expected exactly the 17 unlabeled Dreams');
  await hostedQuery(`do $pass$ begin
    if not exists(select 1 from scopes s join events e on e.id=s.event_id
      join cohabs_demo_passes p on p.scope_id=s.id where s.id='${scope}' and s.labels->>'fixture'='pizza-dinner-party-qa-v1'
      and e.name='Demo: Full Room' and e.active and e.registration_closed and e.archived_at is null
      and e.digest_timezone is null and s.active and not s.matching_paused and p.closed_at is not null and p.cap_cents=60)
      or exists(select 1 from scoring_jobs where scope_id='${scope}' and status in('queued','running'))
      or exists(select 1 from matches where scope_id='${scope}')
      or (select count(*) ${missing})<>17 then raise exception 'Full Room preflight changed'; end if;
    update scopes set matching_paused=true where id='${scope}';
    insert into cohabs_resident_recovery_passes(scope_id) values('${scope}');
  end $pass$;`,true);
  const ready:typeof targets=[];
  try {
    await limited(targets,'Prepared',async t=>{
      const entry=await entryForJob(t.id);
      if(!entry||entry.scope_id!==scope||entry.current_version_id!==t.current_version_id||entry.side!=='dream')throw Error('Target entry changed');
      try{await hydrateVersion(entry);ready.push(t);}
      catch(error){
        if(!(error instanceof Error)||!/^Classifier (omitted|populated|returned|contradicted)/.test(error.message))throw error;
        console.error('Classification still rejected:',String(t.id),error.message);
      }
    });
    await limited(ready,'Scored',async t=>{
      await scoreDream(scope,t.current_version_id);
      const {remaining}=await resumeScoreBatches(scope,t.current_version_id,2);
      if(remaining)throw Error('A target Dream still has an open score batch');
    });
  } finally {
    try{await recomputePairs(scope);}
    finally{
      await hostedQuery(`do $close$ begin
        update cohabs_resident_recovery_passes set closed_at=clock_timestamp() where scope_id='${scope}' and closed_at is null;
        update scoring_jobs j set status='done',error=null where scope_id='${scope}' and kind='retry_score_batches'
          and status='queued' and not exists(select 1 from score_batches b where b.scope_id=j.scope_id
            and b.dream_entry_id=j.entry_id and b.status not in('completed','skipped'));
        update scopes set matching_paused=false where id='${scope}'
          and not exists(select 1 from scoring_jobs where scope_id='${scope}' and status in('queued','running'));
      end $close$;`,true);
      console.log('After:',JSON.stringify(await audit()));
    }
  }
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Pass stopped');process.exitCode=1;});
