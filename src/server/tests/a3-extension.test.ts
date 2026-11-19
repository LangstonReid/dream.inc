import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
import {organizerDigestsEnabled} from '../config.js';
import {tick,retryRuntimeHealth} from '../jobs/worker.js';
import {OPENAI_RETRY_REVISION} from '../ai/retry.js';

test('only the owner-authorized original pass can reach sixty cents; default forty and organization three hundred remain',async()=>{
  const db=await testDatabase({skipMigrations:[
    '20261117002200_mvp_d_organizer_status.sql','20261117002300_mvp_d_digest.sql',
    '20261119003700_membership_confirmation.sql','20261119003800_live_messaging.sql',
  ]});
  try{
    assert.equal((await db.query<{name:string|null}>("select to_regclass('public.organizer_digest_outbox')::text name")).rows[0].name,null);
    const f=await createFixture(db,2);
    const pass='38efb545-d95c-4159-b6ee-d58bbc577ada',scope='6a46bae6-f99c-4ae2-a6c2-3fece8e824d9';
    await db.query("insert into scopes(id,organization_id,kind,name) values($1,$2,'organization','Authorized scope')",[scope,f.org]);
    await db.query(`insert into qa_paid_passes(id,scope_id,campaign,pass_number,started_at,closed_at)
      values($1,$2,'mvp-a-2026-11-17',1,'2026-11-17T14:31:50.227841Z','2026-11-17T22:17:19.938Z')`,[pass,scope]);
    const before=(await db.query<Record<string,unknown>>('select * from qa_paid_passes where id=$1',[pass])).rows[0];
    // Apply the additive migration to an existing pass, as on the hosted DB.
    await db.exec(await readFile(new URL('../../../supabase/migrations/20261117002600_authorized_a3_pass_extension.sql',import.meta.url),'utf8'));
    const after=(await db.query<Record<string,unknown>>('select * from qa_paid_passes where id=$1',[pass])).rows[0];
    assert.deepEqual(after,{...before,cap_cents:'60'});
    await assert.rejects(db.query('update qa_paid_passes set cap_cents=61 where id=$1',[pass]),/check constraint/);
    await assert.rejects(db.query('update qa_paid_passes set id=gen_random_uuid() where id=$1',[pass]),/check constraint/);
    await assert.rejects(db.query('update qa_paid_passes set scope_id=$2 where id=$1',[pass,f.scope]),/check constraint/);
    await assert.rejects(db.query("update qa_paid_passes set campaign='different' where id=$1",[pass]),/check constraint/);
    await assert.rejects(db.query('update qa_paid_passes set pass_number=2 where id=$1',[pass]),/check constraint/);
    const other=(await db.query<{id:string;cap_cents:string}>("insert into qa_paid_passes(scope_id,campaign,pass_number) values($1,'another-pass',1) returning id,cap_cents",[f.scope])).rows[0];
    assert.equal(Number(other.cap_cents),40);
    await assert.rejects(db.query('update qa_paid_passes set cap_cents=41 where id=$1',[other.id]),/check constraint/);
    await assert.rejects(db.query(`insert into qa_paid_passes(scope_id,campaign,pass_number,cap_cents)
      values($1,'mvp-a-2026-11-17',1,60)`,[f.scope]),/check constraint/);
    await db.query('update organizations set ai_budget_cents=1000 where id=$1',[f.org]);
    await db.query('update qa_paid_passes set closed_at=null where id=$1',[pass]);
    await db.query("select reserve_spend($1,'label','gpt-5-mini-2025-08-07',59)",[scope]);
    await assert.rejects(db.query("select reserve_spend($1,'label','gpt-5-mini-2025-08-07',2)",[scope]),/budget/);
    // Historical actual spend is outside this pass but still inside the org cap.
    await db.query(`insert into ai_spend_ledger(scope_id,organization_id,kind,model,cents,created_at)
      values($1,$2,'label','gpt-5-mini-2025-08-07',241,'2026-11-16T00:00:00Z')`,[scope,f.org]);
    await assert.rejects(db.query("select reserve_spend($1,'label','gpt-5-mini-2025-08-07',1)",[f.scope]),/budget/);
  }finally{await db.close();}
});
test('D dispatch is off by default and requires explicit authorization; health identifies the runtime without claiming a stopped worker',async()=>{
  assert.equal(organizerDigestsEnabled({}),false);
  for(const value of ['false','1','TRUE','yes',''])assert.equal(organizerDigestsEnabled({DREAM_ORGANIZER_DIGESTS_ENABLED:value}),false);
  assert.equal(organizerDigestsEnabled({DREAM_ORGANIZER_DIGESTS_ENABLED:'true'}),true);
  const order:string[]=[];
  const deps={claimJob:async()=>undefined,processJob:async()=>{},finishJob:async()=>{},
    dispatchNotifications:async()=>{order.push('transactional');},
    dispatchDigests:async()=>{order.push('digest');},digestsEnabled:()=>false,logNotificationFailure:()=>{}};
  await tick(deps);
  assert.deepEqual(order,['transactional']);
  await tick({...deps,digestsEnabled:()=>true});
  assert.deepEqual(order,['transactional','transactional','digest']);
  const health=retryRuntimeHealth();
  assert.equal(health.retry_revision,OPENAI_RETRY_REVISION);
  assert.equal(health.worker_retry_revision,null);
  assert.deepEqual(Object.keys(health).sort(),['matching_revision','organizer_digests_enabled','retry_revision','worker_matching_revision','worker_retry_revision']);
  assert.equal(health.matching_revision,'score-total-k30-v1-20261118');
  assert.equal(health.worker_matching_revision,null);
});
