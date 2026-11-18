// Read-only: no provider imports, queue writes or reservation changes.
import {hostedQuery} from './hosted-query.js';

async function main(){
  const trials=await hostedQuery(`select e.name,t.scope_id,t.cap_cents,t.started_at,t.closed_at,
    real_trial_committed(t.scope_id) committed_cents,
    t.cap_cents-real_trial_committed(t.scope_id) remaining_cents,
    s.matching_paused,
    (select count(*) from scope_memberships m where m.scope_id=t.scope_id
      and m.left_at is null and m.onboarding_completed_at is not null) completed_members,
    (select count(*) from scoring_jobs j where j.scope_id=t.scope_id and j.status='queued') queued,
    (select count(*) from scoring_jobs j where j.scope_id=t.scope_id and j.status='running') running,
    (select count(*) from scoring_jobs j where j.scope_id=t.scope_id and j.status='done') done,
    (select count(*) from scoring_jobs j where j.scope_id=t.scope_id and j.status='failed') failed
    from real_event_trial t join scopes s on s.id=t.scope_id join events e on e.id=s.event_id`);
  console.log(JSON.stringify({trials,message:trials.length?'Trial status; no data changed':'No real trial has been created yet'},null,2));
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Trial status failed');process.exitCode=1;});
