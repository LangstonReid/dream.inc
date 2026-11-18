import assert from 'node:assert/strict';
import {test} from 'node:test';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
import {SCORING_MODEL} from '../ai/models.js';

test('launch health detects age, recent failures, webhook silence and actual plus open budget',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,2);
    const health=async()=>(await db.query<{data:{healthy:boolean;stuckJobs:number;recentFailedJobs:number;
      webhookStale:boolean;lowBudgetOrganizations:number}}>('select launch_readiness_health() data')).rows[0].data;
    assert.equal((await health()).healthy,true);
    const id=(await db.query<{id:string}>("select id from scoring_jobs where scope_id=$1 limit 1",[f.scope])).rows[0].id;
    await db.query("update scoring_jobs set status='running' where id=$1",[id]);
    await db.query("update scoring_jobs set status_changed_at=now()-interval '11 minutes',locked_at=now() where id=$1",[id]);
    assert.equal((await health()).stuckJobs,1,'lease heartbeat must not hide a job running over ten minutes');
    await db.query("update scoring_jobs set status='done' where id=$1",[id]);
    await db.query("update scoring_jobs set status='failed' where id in(select id from scoring_jobs where scope_id=$1 and status='queued' limit 4)",[f.scope]);
    assert.equal((await health()).recentFailedJobs,4);
    assert.equal((await health()).healthy,false);
    await db.query("update scoring_jobs set status_changed_at=now()-interval '2 hours' where status='failed'");
    assert.equal((await health()).recentFailedJobs,0);
    await db.query('update organizations set ai_budget_cents=10 where id=$1',[f.org]);
    const reservation=(await db.query<{id:string}>(
      "select reserve_spend($1,'score',$2,9) id",[f.scope,SCORING_MODEL])).rows[0].id;
    assert.equal((await health()).lowBudgetOrganizations,1,'open reservations count');
    await db.query('select release_spend($1)',[reservation]);
    assert.equal((await health()).lowBudgetOrganizations,0,'released reservations do not count');
    await db.query("insert into ai_spend_ledger(scope_id,organization_id,kind,model,cents) values($1,$2,'score',$3,9)",[f.scope,f.org,SCORING_MODEL]);
    assert.equal((await health()).lowBudgetOrganizations,1,'actual cents count');
    await db.query('update organizations set ai_budget_cents=500 where id=$1',[f.org]);
    const [a,b]=f.people;
    const dream=f.rows.find(r=>r.person===a&&r.side==='dream')!,give=f.rows.find(r=>r.person===b&&r.side==='give')!;
    const match=(await db.query<{id:string}>(`insert into matches(scope_id,person_a,person_b,matched_dream_version_id,
      matched_give_version_id,accepted_by_organizer_id)
      values($1,least($2::uuid,$3::uuid),greatest($2::uuid,$3::uuid),$4,$5,$2) returning id`,
      [f.scope,a,b,dream.version,give.version])).rows[0].id;
    const notice=(await db.query<{id:string}>(
      "insert into notification_outbox(person_id,match_id,kind,dedupe_key) values($1,$2,'introduction','health-mail') returning id",[a,match])).rows[0].id;
    await db.query(`insert into message_log(outbox_id,match_id,email_type,person_id,status,provider_id)
      values($1,$2,'introduction',$3,'submitted','health-provider')`,[notice,match,a]);
    assert.equal((await health()).webhookStale,true);
    await db.query(`insert into notification_webhook_events(event_id,provider_id,event_type,occurred_at)
      values('health-event','health-provider','email.delivered',now())`);
    assert.equal((await health()).healthy,true);
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select launch_readiness_health()'),/permission denied/);
  }finally{await db.exec('reset role');await db.close();}
});
