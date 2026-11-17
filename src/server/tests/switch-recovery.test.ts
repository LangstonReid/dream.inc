import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';

test('provider switch recovers only expired jobs with the owning lease',async()=>{
 const db=await testDatabase();
 try{
  const f=await createFixture(db,2);
  const lease='11111111-1111-4111-a111-111111111111';
  await db.query('delete from scoring_jobs');
  await db.query(`insert into scoring_jobs(kind,scope_id,reason,status,attempts,locked_at,lease_token)
   values('score_entry',$1,'expired','running',1,now()-interval '6 minutes',gen_random_uuid()),
   ('score_entry',$1,'live','running',1,now(),gen_random_uuid())`,[f.scope]);
  await assert.rejects(db.query('select recover_switch_jobs($1)',[lease]),/lease expired/);
  await db.query('select begin_provider_switch($1)',[lease]);
  const result=await db.query<{n:number}>('select recover_switch_jobs($1) n',[lease]);
  assert.equal(result.rows[0].n,1);
  const rows=await db.query<{reason:string;status:string;lease_token:string|null}>(
   'select reason,status,lease_token from scoring_jobs order by reason');
  assert.equal(rows.rows[0].status,'queued');
  assert.equal(rows.rows[0].lease_token,null);
  assert.equal(rows.rows[1].status,'running');
  assert.ok(rows.rows[1].lease_token);
  await db.exec('set role authenticated');
  await assert.rejects(db.query('select recover_switch_jobs($1)',[lease]),/permission denied/);
 }finally{await db.close();}
});
