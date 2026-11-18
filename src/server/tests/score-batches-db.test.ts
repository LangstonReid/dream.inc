import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';

test('offline migration: durable one-batch retry, atomic full reasons, stale leases and authorization',async()=>{
  const db=await testDatabase();
  try{
    const fixture=await createFixture(db,4);
    const dreams=fixture.rows.filter(r=>r.person===fixture.people[0]&&r.side==='dream');
    const gives=fixture.rows.filter(r=>r.person!==fixture.people[0]&&r.side==='give').slice(0,2);
    const ids=gives.map(r=>String(r.version));
    const cache=async(dream:string)=>{
      for(const id of ids)await db.query(`insert into match_scores(scope_id,dream_version_id,give_version_id,prescore,scorer_version)
        values($1,$2,$3,70,1) on conflict do nothing`,[fixture.scope,dream,id]);
    };
    const claim=async(dream:string)=>(await db.query<{id:string;lease_token:string;format_retry:boolean}>(
      'select * from claim_score_batch($1,$2,1,$3::uuid[])',[fixture.scope,dream,ids])).rows;
    const fail=async(lease:{id:string;lease_token:string})=>(await db.query<{outcome:string}>(
      'select fail_score_batch($1,$2) outcome',[lease.id,lease.lease_token])).rows[0].outcome;
    const row=async(id:string)=>(await db.query<{status:string;validation_failures:number;failure_code:string}>(
      'select status,validation_failures,failure_code from score_batches where id=$1',[id])).rows[0];
    const reason=(n:number)=>Array.from({length:n},(_,i)=>`word${i}`).join(' ');
    const payload=(lastWords=20)=>ids.map((id,i)=>({candidateId:id,total:75,
      dims:{direct:80,indirect:20,velocity:70,context:75,actionability:90},
      reason:i===0?reason(13):`\t${reason(lastWords).replaceAll(' ','\n')}\n`}));
    const write=(lease:{id:string;lease_token:string},scores:unknown)=>db.query(
      'select write_score_batch($1,$2,$3::jsonb)',[lease.id,lease.lease_token,JSON.stringify(scores)]);

    const d=String(dreams[0].version);await cache(d);
    const [first]=await claim(d);assert.equal(first.format_retry,false);
    assert.equal((await claim(d)).length,0,'concurrent claimant cannot issue another request');
    assert.ok((await db.query(
      "select 1 from scoring_jobs where kind='retry_score_batches' and run_after>now() and entry_id=$1",[dreams[0].id])).rows.length,
      'a live lease retains delayed recovery work rather than losing the batch');
    assert.equal(await fail(first),'retry_pending');
    assert.equal((await row(first.id)).validation_failures,1);
    const jobs=await db.query<{kind:string;entry_id:string}>(
      "select kind,entry_id from scoring_jobs where kind='retry_score_batches' and scope_id=$1",[fixture.scope]);
    assert.equal(jobs.rows.length,1);assert.equal(jobs.rows[0].entry_id,dreams[0].id);
    assert.ok((await db.query("select 1 from scoring_jobs where kind='score_entry' and scope_id=$1",[fixture.scope])).rows.length>0,
      'validation retry did not replace unrelated queued edit jobs');
    const [retry]=await claim(d);assert.equal(retry.id,first.id);assert.equal(retry.format_retry,true);
    await assert.rejects(write(retry,payload(21)),/Invalid score batch response/);
    const unicodeTooLong=payload();unicodeTooLong[1].reason=reason(21).replaceAll(' ','\u00a0');
    await assert.rejects(write(retry,unicodeTooLong),/Invalid score batch response/);
    const whitespaceOnly=payload();whitespaceOnly[1].reason='\uFEFF\u2003';
    await assert.rejects(write(retry,whitespaceOnly),/Invalid score batch response/);
    assert.equal((await db.query('select 1 from match_scores where dream_version_id=$1 and llm_score is not null',[d])).rows.length,0,
      'invalid last row did not partially persist the first valid row');
    await assert.rejects(write(retry,[payload()[0],payload()[0]]),/candidate tokens/);
    assert.equal(await fail(retry),'skipped');
    assert.equal((await row(retry.id)).validation_failures,2);
    assert.equal((await claim(d)).length,0,'restarts cannot turn skipped batches into unlimited retries');
    await assert.rejects(fail(retry),/lease lost/);

    const d2=String(dreams[1].version);await cache(d2);
    const [valid]=await claim(d2);
    const unicodeValid=payload();unicodeValid[1].reason=`\uFEFF${reason(20).replaceAll(' ','\u00a0')}\u2003`;
    await write(valid,unicodeValid);
    const saved=(await db.query<{reason:string;llm_score:number;reason_hex:string}>(
      "select reason,llm_score,encode(convert_to(reason,'UTF8'),'hex') reason_hex from match_scores where dream_version_id=$1 order by give_version_id",[d2])).rows;
    assert.equal(saved.length,2);assert.ok(saved.every(s=>s.llm_score===100),'legacy0..100 components use the exact formula and clamp, not provider75');
    // WASM's per-field TextDecoder can consume a leading BOM on retrieval;
    // compare bytes inside PostgreSQL to verify the actual stored value.
    assert.ok(saved.some(s=>s.reason_hex===Buffer.from(unicodeValid[1].reason).toString('hex')),
      'full 20-word reason and Unicode whitespace retained in storage');
    assert.equal((await row(valid.id)).status,'completed');
    assert.equal((await claim(d2)).length,0);

    const d3=String(dreams[2].version);await cache(d3);
    const [initial]=await claim(d3);await fail(initial);
    const [providerAttempt]=await claim(d3);
    await db.query('select release_score_batch($1,$2)',[providerAttempt.id,providerAttempt.lease_token]);
    assert.equal((await row(initial.id)).status,'retry_pending');
    assert.equal((await row(initial.id)).validation_failures,1,'provider/budget errors do not become invalid-output counts');
    const [crashedRetry]=await claim(d3);assert.equal(crashedRetry.format_retry,true);
    await db.query("update score_batches set locked_at=now()-interval '16 minutes' where id=$1",[crashedRetry.id]);
    assert.equal((await claim(d3)).length,0,'unknown crashed retry is not issued again');
    assert.equal((await row(initial.id)).failure_code,'retry_outcome_unknown');
    assert.equal((await db.query('select 1 from ai_spend_ledger')).rows.length,0,'no invented usage or reservation settlement');

    const column=(await db.query<{data_type:string;character_maximum_length:number|null}>(
      "select data_type,character_maximum_length from information_schema.columns where table_schema='public' and table_name='match_scores' and column_name='reason'")).rows[0];
    assert.equal(column.data_type,'text');assert.equal(column.character_maximum_length,null);
    await db.exec('set role authenticated');
    await assert.rejects(claim(d),/permission denied/);
    await assert.rejects(db.query('select * from score_batches'),/permission denied/);
    await db.exec('reset role');
    await db.query('select dream_private.erase_person_history($1)',[fixture.people[1]]);
    assert.equal((await db.query('select 1 from score_batches')).rows.length,0,
      'verified erasure removes incoming batch metadata as well as outgoing history');
  }finally{await db.close();}
});
