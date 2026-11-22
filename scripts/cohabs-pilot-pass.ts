import { mkdir, writeFile } from 'node:fs/promises';
import { hostedQuery } from './hosted-query.js';
import { providerMode } from '../src/server/config.js';
import { checked, db } from '../src/server/data/client.js';
import { hydrateVersion } from '../src/server/data/hydration.js';
import { recomputePairs, scopeDreams } from '../src/server/data/matching.js';
import { scoreDream } from '../src/server/matching/pipeline.js';
import { resumeScoreBatches } from '../src/server/matching/score-batches.js';

const full = '3f94f17b-9a6b-44b0-a00a-501b710477a6';
const live = 'abdea111-90e6-4cdf-871a-88ecd67d39b7';

async function evidence() {
  return hostedQuery(`select e.name,s.matching_min_members,s.matching_paused,e.registration_closed,o.ai_budget_cents,
    cap.started_at,cap.closed_at,cap.cap_cents,
    (select count(*)::int from scope_memberships where scope_id=s.id and left_at is null and onboarding_completed_at is not null) completed,
    (select count(*)::int from entries i join entry_labels l on l.entry_version_id=i.current_version_id where i.scope_id=s.id and i.state='active' and l.labeler='gpt-5-mini-2025-08-07') labels,
    (select count(*)::int from entries i join entry_embeddings v on v.entry_version_id=i.current_version_id where i.scope_id=s.id and i.state='active' and v.embedding_space='openai-te3s-1536') vectors,
    (select count(*)::int from matches where scope_id=s.id) accepted,
    (select count(*)::int from membership_confirmation_outbox where scope_id=s.id) confirmation_outbox,
    (select count(*)::int from notification_outbox n join matches m on m.id=n.match_id where m.scope_id=s.id) notification_outbox,
    (select coalesce(sum(l.cents),0) from ai_spend_ledger l where l.scope_id=s.id and not l.reservation and l.created_at>=cap.started_at) actual_cents,
    (select coalesce(sum(l.cents),0) from ai_spend_ledger l left join ai_spend_resolutions r on r.reservation_id=l.id
      where l.scope_id=s.id and l.reservation and r.reservation_id is null) open_cents,
    (select coalesce(jsonb_object_agg(kind,cents),'{}') from (select kind,sum(cents) cents from ai_spend_ledger
      where scope_id=s.id and not reservation and created_at>=cap.started_at group by kind) x) actual_by_kind,
    (select jsonb_build_object('total',count(*),'at50',count(*) filter(where p.headline_score>=50),
      'at60',count(*) filter(where p.headline_score>=60),'at75',count(*) filter(where p.headline_score>=75),
      'reciprocal',count(*) filter(where p.reciprocal))
      from pair_scores p where p.scope_id=s.id and p.status in ('new','seen')) pairs,
    (select coalesce(jsonb_agg(to_jsonb(x) order by x.score desc,x.person_a,x.person_b),'[]') from
      (select a.display_name person_a,b.display_name person_b,p.headline_score score,p.reciprocal,
        (select jsonb_build_object('dream',dv.accepted_text,'give',gv.accepted_text,'reason',ms.reason)
         from match_scores ms join entry_versions dv on dv.id=ms.dream_version_id
         join entry_versions gv on gv.id=ms.give_version_id where ms.id=p.best_ab_score_id) a_to_b,
        (select jsonb_build_object('dream',dv.accepted_text,'give',gv.accepted_text,'reason',ms.reason)
         from match_scores ms join entry_versions dv on dv.id=ms.dream_version_id
         join entry_versions gv on gv.id=ms.give_version_id where ms.id=p.best_ba_score_id) b_to_a
       from pair_scores p join people a on a.id=p.person_a join people b on b.id=p.person_b
       where s.id='${full}' and p.scope_id=s.id and p.status in ('new','seen')
       order by p.headline_score desc,p.person_a,p.person_b limit 8) x) top_pairs
   from scopes s join events e on e.id=s.event_id join organizations o on o.id=s.organization_id
   join cohabs_demo_passes cap on cap.scope_id=s.id where s.id in ('${full}','${live}') order by e.name`);
}

async function runLimited<T>(items:T[], work:(item:T)=>Promise<void>, label:string) {
  for(let i=0;i<items.length;i+=3) {
    const settled=await Promise.allSettled(items.slice(i,i+3).map(work));
    const failure=settled.find(r=>r.status==='rejected');
    if(failure?.status==='rejected')throw failure.reason;
    console.log(`${label}: ${Math.min(items.length,i+3)}/${items.length}`);
  }
}

async function run(resume:boolean) {
  if(providerMode()!=='openai')throw Error('The paid pass requires the configured direct provider');
  // This writes only the guard for this exact fixture. The only allowed
  // continuation preserves the original start and charged reservations.
  await hostedQuery(`do $open$ begin
    if not exists(select 1 from scopes s join events e on e.id=s.event_id
      join organizations o on o.id=s.organization_id
      where s.id='${full}' and s.active and s.matching_paused
        and s.labels->>'fixture'='pizza-dinner-party-qa-v1' and e.name='Demo: Full Room'
        and e.active and e.registration_closed and e.archived_at is null and e.digest_timezone is null
        and o.ai_budget_cents=100)
      or (select count(*) from scope_memberships m join people p on p.id=m.person_id
        where m.scope_id='${full}' and m.role='attendee' and m.left_at is null
          and p.auth_user_id is null and p.email like 'pizza-dinner-%@example.invalid')<>22
      or exists(select 1 from scoring_jobs where scope_id='${full}')
      ${resume?'':`or exists(select 1 from ai_spend_ledger where scope_id='${full}')`}
      or exists(select 1 from matches where scope_id='${full}')
      or exists(select 1 from membership_confirmation_outbox where scope_id='${full}')
    then raise exception 'Full Room preflight did not match the isolated fixture'; end if;
    update cohabs_demo_passes set ${resume?'':'started_at=now(),'}closed_at=null where scope_id='${full}'
      and cap_cents=60 and closed_at is not null and ${resume?`started_at<closed_at
        and (select coalesce(sum(cents),0) from ai_spend_ledger where scope_id='${full}' and not reservation
          and created_at>=started_at)=2.249855`:'started_at=closed_at'};
    if not found then raise exception 'The one-time pass is not at the expected checkpoint'; end if;
  end $open$;`,true);
  let successful=false;
  try {
    const versions=checked(await db().from('entries')
      .select('id,scope_id,side,current_version_id,entry_versions!entries_current_version(*)')
      .eq('scope_id',full).eq('state','active').order('id'))??[];
    if(versions.length!==132)throw Error('Expected 132 current entries');
    // The initial run reached the first nine entries. Eight persisted and one
    // exhausted validation. Do not buy another attempt on that entry.
    const failures: {entry:string;error:string}[]=[];
    if(resume){
      const attempted=versions.slice(0,9);
      const labels=checked(await db().from('entry_labels').select('entry_version_id')
        .in('entry_version_id',attempted.map(e=>e.current_version_id)))??[];
      const present=new Set(labels.map(l=>l.entry_version_id));
      const failed=attempted.filter(e=>!present.has(e.current_version_id));
      if(failed.length!==1)throw Error('Unexpected number of entries at classifier checkpoint');
      failures.push({entry:failed[0].id,error:'Classifier omitted who_tags without a no-signal explanation'});
      console.error('Skipped prior exhausted classifier entry:',JSON.stringify(failures[0]));
    }
    await runLimited(resume?versions.slice(9):versions,async entry=>{
      try{await hydrateVersion({...entry,side:entry.side as 'dream'|'give'});}
      catch(error){
        if(!(error instanceof Error)||!/^(Classifier (omitted |populated |returned the wrong |contradicted )|Dream proof_strength must be null)/.test(error.message))throw error;
        const failure={entry:entry.id,error:error.message};
        failures.push(failure);
        console.error('Skipped exhausted classifier entry:',JSON.stringify(failure));
      }
    },'Processed remaining entries');
    console.log(`Classifier validation failures: ${failures.length}`);
    const dreams=await scopeDreams(full);
    if(dreams.length!==66)throw Error('Expected 66 current Dreams');
    await runLimited(dreams,async dream=>{
      await scoreDream(full,dream.current_version_id);
      const retries=await resumeScoreBatches(full,dream.current_version_id,2);
      if(retries.remaining)throw Error('A score batch needs bounded recovery');
    },'Scored Dream lists');
    await recomputePairs(full);
    successful=true;
  } finally {
    // Rebuild even on a bounded stop so partial, ledger-backed results can be
    // reported. Close the pass before making a completed room available.
    try {if(!successful)await recomputePairs(full);}
    finally {
      await hostedQuery(`do $close$ begin
        update cohabs_demo_passes set closed_at=clock_timestamp() where scope_id='${full}' and closed_at is null;
        ${successful?`update scoring_jobs set status='done',error=null
          where scope_id='${full}' and kind='retry_score_batches' and status='queued';
        update scopes set matching_paused=false where id='${full}' and matching_paused;`:''}
      end $close$;`,true);
    }
  }
}

async function main(){
  const args=process.argv.slice(2);
  if(args.length>1||(args.length===1&&!['--confirm-full-room-only','--resume-classifier-checkpoint'].includes(args[0])))throw Error('Use no flag for the audit');
  if(args.length)try{await run(args[0]==='--resume-classifier-checkpoint');}catch(error){
    console.error('Full Room stopped:',error instanceof Error?error.message:'unexpected error');
    process.exitCode=1;
  }
  const rows=await evidence();
  await mkdir('generated-artifacts',{recursive:true});
  await writeFile('generated-artifacts/cohabs-pilot-evidence.json',JSON.stringify(rows,null,2));
  for(const {top_pairs,...summary} of rows)console.log(JSON.stringify(summary));
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Cohabs audit failed');process.exitCode=1;});
