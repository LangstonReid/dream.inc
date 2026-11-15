import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
import {LABEL_MODEL,SCORING_MODEL,OPENAI_EMBEDDING_SPACE,MODEL_PRICES} from '../ai/models.js';
import {providerMode} from '../config.js';

test('requested model split, pricing and missing-key guard are explicit',()=>{
  assert.equal(LABEL_MODEL,'gpt-5-nano-2025-08-07');
  assert.equal(SCORING_MODEL,'gpt-5-mini-2025-08-07');
  assert.deepEqual(MODEL_PRICES[SCORING_MODEL],{input:.25,output:2});
  assert.deepEqual(MODEL_PRICES[LABEL_MODEL],{input:.05,output:.4});
  assert.throws(()=>providerMode({AI_PROVIDER:'openai'}),/OPENAI_API_KEY.*startup/);
});

test('Stage A never mixes embedding spaces; provider refresh preserves immutable history',async()=>{
  const db=await testDatabase();
  try{
    const fixture=await createFixture(db,6);
    let chosen=fixture.rows[0],candidates:{give_version_id:string}[]=[];
    for(const dream of fixture.rows.filter(r=>r.side==='dream')){
      const result=await db.query<{give_version_id:string}>('select * from candidate_gives($1,15)',[dream.version]);
      if(result.rows.length){chosen=dream;candidates=result.rows;break;}
    }
    assert.ok(candidates.length,'Fixture must have an eligible candidate before testing isolation');
    await db.query("update entry_embeddings set embedding_space=$1 where kind='counterpart' and entry_version_id<>$2",[OPENAI_EMBEDDING_SPACE,chosen.version]);
    assert.equal((await db.query('select * from candidate_gives($1,15)',[chosen.version])).rows.length,0);
    await db.query("update entry_embeddings set embedding_space=$1 where kind='counterpart' and entry_version_id=$2",[OPENAI_EMBEDDING_SPACE,chosen.version]);
    const aligned=await db.query<{embedding_space:string}>("select b.embedding_space from candidate_gives($1,15) c join entry_embeddings b on b.entry_version_id=c.give_version_id and b.kind='counterpart'",[chosen.version]);
    assert.ok(aligned.rows.length);
    assert.ok(aligned.rows.every(r=>r.embedding_space===OPENAI_EMBEDDING_SPACE));

    const lease=randomUUID();
    await db.query("update scoring_jobs set status='done'");
    await db.query('select begin_provider_switch($1)',[lease]);
    await db.query('select begin_provider_switch($1)',[lease]);
    await assert.rejects(db.query('select begin_provider_switch($1)',[randomUUID()]),/Another provider switch/);
    assert.equal((await db.query("select * from claim_scoring_job('stub')")).rows.length,0);
    for(const row of fixture.rows){
      const refreshed=await db.query<{id:string}>('select refresh_provider_version($1,$2,$3,$4,$5,$6,$7) id',
        [lease,row.id,row.version,row.labels,row.embedding,row.embedding,OPENAI_EMBEDDING_SPACE]);
      assert.notEqual(refreshed.rows[0].id,row.version);
      assert.equal((await db.query('select 1 from entry_versions where id=$1',[row.version])).rows.length,1);
    }
    await db.query('select finish_provider_switch($1,true,$2)',[lease,LABEL_MODEL]);
    assert.equal((await db.query<{n:number}>("select count(*)::int n from scoring_jobs where status='queued'")).rows[0].n,36);
    assert.equal((await db.query("select * from claim_scoring_job('stub')")).rows.length,0);
    assert.equal((await db.query("select * from claim_scoring_job('openai')")).rows.length,1);
    const health=await db.query<{health:{last_claim_at:string;running:number}}>('select matching_worker_health() health');
    assert.ok(health.rows[0].health.last_claim_at);
    assert.equal(health.rows[0].health.running,1);
    await assert.rejects(db.query('delete from entry_versions where id=$1',[chosen.version]),/append-only/);
  }finally{await db.close();}
});
