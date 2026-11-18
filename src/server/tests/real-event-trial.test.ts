import assert from 'node:assert/strict';
import {test} from 'node:test';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
import {SCORING_MODEL} from '../ai/models.js';
import {processJob} from '../matching/pipeline.js';

test('real-event cap is installed before entry capture and counts actual plus unresolved reservations',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,2);
    await db.query('insert into auth.users(id,email) select id,email from people where id=$1',[f.people[0]]);
    await db.query('update people set auth_user_id=id where id=$1',[f.people[0]]);
    assert.equal((await db.query('select * from real_event_trial')).rows.length,0,'migration grants no paid allowance by itself');
    const event={id:'real-pod-pizza-trial',name:'Real PoD Pizza Dinner',token:'real-pod-pizza-trial',active:true};
    const eid=(await db.query<{id:string}>('select capture_save_event($1,$2::jsonb) id',[f.people[0],JSON.stringify(event)])).rows[0].id;
    const scope=(await db.query<{id:string}>('select id from scopes where event_id=$1',[eid])).rows[0].id;
    const permit=(await db.query<{cap_cents:string;closed_at:string|null}>('select * from real_event_trial where scope_id=$1',[scope])).rows[0];
    assert.equal(Number(permit.cap_cents),100);
    assert.equal(permit.closed_at,null);
    const reserve=async(cents:number)=>(await db.query<{id:string}>(
      "select reserve_spend($1,'score',$2,$3) id",[scope,SCORING_MODEL,cents])).rows[0].id;
    const total=async()=>Number((await db.query<{n:string}>('select real_trial_committed($1) n',[scope])).rows[0].n);
    const first=await reserve(70);
    await assert.rejects(reserve(31),/100-cent cap/);
    await db.query('select settle_spend($1,1000000,0,0)',[first]);
    assert.equal(await total(),25,'settled actual replaces its reservation');
    const second=await reserve(75);
    assert.equal(await total(),100);
    await assert.rejects(reserve(.001),/100-cent cap/);
    await db.query('select release_spend($1)',[second]);
    assert.equal(await total(),25);
    await reserve(1);
    assert.equal(await total(),26,'unknown open liability stays counted');
    await db.query("update events set name='Renamed trial' where id=$1",[eid]);
    await assert.rejects(reserve(75),/100-cent cap/,'renaming does not bypass the fixed scope cap');
    await db.query('update real_event_trial set closed_at=now() where scope_id=$1',[scope]);
    await assert.rejects(reserve(1),/trial is closed/);
    assert.equal(await total(),26,'closing does not release any historic liability');
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from real_event_trial'),/permission denied/);
    await assert.rejects(db.query('select real_trial_committed($1)',[scope]),/permission denied/);
  }finally{await db.exec('reset role');await db.close();}
});

test('an entryless score-entry sentinel completes without any provider or database request',async(t)=>{
  t.mock.method(globalThis,'fetch',async()=>{throw Error('Sentinel must never request a network service');});
  await processJob({id:'probe',scope_id:'scope',kind:'score_entry',entry_id:null,attempts:1,lease_token:'probe'});
});
