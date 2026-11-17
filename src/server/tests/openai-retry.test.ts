import {test} from 'node:test';
import assert from 'node:assert/strict';
import {OpenAIHTTP} from '../ai/openai.js';
import {ProviderRetryError,retryDelay,sanitized429Body} from '../ai/retry.js';
import {SCORING_MODEL} from '../ai/models.js';
import {tick} from '../jobs/worker.js';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';

test('Retry-After dates/seconds are honored with a two-second exponential floor',()=>{
  const now=Date.parse('2026-11-17T12:00:00Z');
  assert.equal(retryDelay(0,'7',now),7000);
  assert.equal(retryDelay(1,'Tue, 17 Nov 2026 12:00:09 GMT',now),9000);
  assert.equal(retryDelay(2,'Tue, 17 Nov 2026 11:59:59 GMT',now),8000);
  assert.equal(retryDelay(3,'invalid',now),16000);
});
test('five rejected requests log only a safe body, then defer; network uncertainty retains spend',async()=>{
  const previous=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='test-only';
  try{
    let calls=0,released=0,reserved=0;
    const delays:number[]=[],logs:unknown[]=[];
    const http=new OpenAIHTTP({
      reserveSpend:async()=>String(++reserved),recordSpend:async()=>{throw Error('unexpected settlement');},
      releaseSpend:async()=>{released++;},
      fetch:async()=>{calls++;return Response.json({error:{code:'insufficient_quota',type:'secret@example.invalid',
        message:'Bearer sk-secret attendee name',request:'private'}},{status:429,headers:{'retry-after':'3'}});},
    },{sleep:async ms=>{delays.push(ms);},now:()=>0,log:event=>{logs.push(event);}});
    await assert.rejects(http.request('s','score','chat/completions',{model:SCORING_MODEL},1),ProviderRetryError);
    assert.equal(calls,5);assert.equal(reserved,5);assert.equal(released,5);assert.equal(logs.length,5);
    assert.deepEqual(delays,[3000,4000,8000,16000]);
    assert.match(JSON.stringify(logs),/"category":"quota"/);
    assert.doesNotMatch(JSON.stringify(logs),/sk-secret|attendee|secret@example|private/);
    assert.equal(sanitized429Body({error:{code:'rate_limit_exceeded'}}).category,'rate');
    assert.equal(sanitized429Body('private non-json body').category,'unknown');
    let unknownReleases=0,unknownCalls=0;
    const uncertain=new OpenAIHTTP({reserveSpend:async()=>String(++unknownCalls),
      recordSpend:async()=>'',releaseSpend:async()=>{unknownReleases++;},
      fetch:async()=>{throw Error('network');}},
      {sleep:async()=>{},now:()=>0,log:()=>{}});
    await assert.rejects(uncertain.request('s','score','chat/completions',{model:SCORING_MODEL},1),ProviderRetryError);
    assert.equal(unknownCalls,5);assert.equal(unknownReleases,0);
  }finally{if(previous===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=previous;}
});
test('separate HTTP instances share the process-wide three-in-flight cap',async()=>{
  const previous=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='test-only';
  try{
    let active=0,peak=0;
    const io={reserveSpend:async()=>'',recordSpend:async()=>'',releaseSpend:async()=>{},
      fetch:async()=>{active++;peak=Math.max(peak,active);
        await new Promise(resolve=>setImmediate(resolve));active--;
        return Response.json({usage:{prompt_tokens:1,completion_tokens:1}});}};
    const clients=[new OpenAIHTTP(io),new OpenAIHTTP(io)];
    await Promise.all(Array.from({length:12},(_,i)=>clients[i%2].request('s','score','chat/completions',{model:SCORING_MODEL},1)));
    assert.equal(peak,3);
  }finally{if(previous===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=previous;}
});
test('worker routes exhausted provider retries to recoverable finish even after three job attempts',async()=>{
  const errors:unknown[]=[];
  await tick({claimJob:async()=>({id:'id',kind:'score_entry',entry_id:'e',scope_id:'s',attempts:9,lease_token:'l'}),
    processJob:async()=>{throw new ProviderRetryError();},finishJob:async(_job,error)=>{errors.push(error);},
    dispatchNotifications:async()=>{},logNotificationFailure:()=>{}});
  assert.deepEqual(errors,['provider_retry']);
  assert.equal(new ProviderRetryError(1_200_000).retryAfterMs,1_200_000);
});
test('SQL requeues exhausted provider retries ten minutes later, never permanently fails',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,2);
    const j=(await db.query<{id:string;lease_token:string}>(`insert into scoring_jobs(kind,scope_id,reason,status,attempts,lease_token,locked_at)
      values('recompute_pairs',$1,'retry test','running',9,gen_random_uuid(),now()) returning id,lease_token`,[f.scope])).rows[0];
    await db.query("select finish_scoring_job($1,$2,'provider_retry',true)",[j.id,j.lease_token]);
    const row=(await db.query<{status:string;attempts:number;seconds:number}>(`select status,attempts,
      extract(epoch from run_after-now())::int seconds from scoring_jobs where id=$1`,[j.id])).rows[0];
    assert.equal(row.status,'queued');assert.equal(row.attempts,0);assert.ok(row.seconds>=599&&row.seconds<=600);
    await db.query("update scoring_jobs set status='running',lease_token=$2,attempts=8 where id=$1",[j.id,j.lease_token]);
    await db.query("select finish_scoring_job($1,$2,'provider_retry:1200',true)",[j.id,j.lease_token]);
    const longer=(await db.query<{status:string;seconds:number}>(`select status,
      extract(epoch from run_after-now())::int seconds from scoring_jobs where id=$1`,[j.id])).rows[0];
    assert.equal(longer.status,'queued');assert.ok(longer.seconds>=1199&&longer.seconds<=1200);
  }finally{await db.close();}
});
test('a pass retains unknown reservations from before its baseline in the atomic forty-cent cap',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,2);
    await db.query('update organizations set ai_budget_cents=300 where id=$1',[f.org]);
    const unknown=(await db.query<{id:string}>("select reserve_spend($1,'score',$2,9) id",[f.scope,SCORING_MODEL])).rows[0].id;
    // Emulate a pre-pass reservation without modifying append-only history.
    await db.query("insert into qa_paid_passes(scope_id,campaign,pass_number,started_at) values($1,'retry-cap-test',1,now()+interval '1 millisecond')",[f.scope]);
    await db.query("select reserve_spend($1,'score',$2,30)",[f.scope,SCORING_MODEL]);
    await assert.rejects(db.query("select reserve_spend($1,'score',$2,2)",[f.scope,SCORING_MODEL]),/budget/);
    assert.equal((await db.query<{n:number}>('select count(*)::int n from ai_spend_resolutions where reservation_id=$1',[unknown])).rows[0].n,0);
  }finally{await db.close();}
});
