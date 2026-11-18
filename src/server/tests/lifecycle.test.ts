import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from '../data/test-database.js';
import {createFixture,scoreFixture} from '../data/synthetic-fixtures.js';
import {emptyLabels,fingerprint} from '../labeling/normalize.js';
import {hashedEmbedding} from '../ai/stub.js';
import type {LabelRow} from '../labeling/types.js';

test('editing, acceptance, capacity, deletion, leases, budgets and history are transactional',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,6);
    // Force a strong capacity-backed compatible pair for deterministic tests.
    const d=f.rows.find(r=>r.person===f.people[1]&&r.side==='dream')!;
    const g=f.rows.find(r=>r.person===f.people[2]&&r.side==='give')!;
    await db.query(`insert into match_scores(scope_id,dream_version_id,give_version_id,prescore,llm_score,dims,scorer_version) values($1,$2,$3,90,90,'{"direct":9,"indirect":9,"velocity":9,"context":9,"actionability":9}',1)`,[f.scope,d.version,g.version]);
    await db.query('select recompute_scope_pairs($1)',[f.scope]);
    const args=[f.people[0],f.scope,f.people[1],f.people[2]];
    const accepted=await db.query<{id:string}>("select pair_action($1,$2,$3,$4,'accept') id",args);
    assert.ok(accepted.rows[0].id);
    const matchId=accepted.rows[0].id;
    await assert.rejects(db.query('select respond_to_match($1,$2,true)',[f.people[4],matchId]),/Access denied/);
    await db.query('select respond_to_match($1,$2,true)',[d.person,matchId]);
    assert.equal((await db.query<{v:string|null}>('select unlocked_at::text v from matches where id=$1',[matchId])).rows[0].v,null);
    await db.query('select respond_to_match($1,$2,true)',[g.person,matchId]);
    assert.ok((await db.query<{v:string|null}>('select unlocked_at::text v from matches where id=$1',[matchId])).rows[0].v);
    await db.query('select respond_to_match($1,$2,false)',[g.person,matchId]);
    assert.equal((await db.query<{v:string|null}>('select unlocked_at::text v from matches where id=$1',[matchId])).rows[0].v,null);
    assert.equal((await db.query<{n:number}>('select capacity_used n from entries where id=$1',[g.id])).rows[0].n,1);
    assert.equal((await db.query<{id:string}>("select pair_action($1,$2,$3,$4,'accept') id",args)).rows[0].id,accepted.rows[0].id);
    assert.equal((await db.query<{n:number}>('select capacity_used n from entries where id=$1',[g.id])).rows[0].n,1);
    await assert.rejects(db.query("select pair_action($1,$2,$3,$4,'skip')",[f.people[4],...args.slice(1)]),/Organizer access/);
    const original=(d.labels as LabelRow);
    const cosmeticSlots={...(d.slots as object),done_when:{value:'Next week',source:'typed'}};
    const embedding=JSON.stringify(hashedEmbedding(String(d.text)));
    await db.query("update scoring_jobs set status='done'");
    await db.query('select save_entry($1,$2,$3,$4::smallint,$5,$6,$7,$8,$9,$10,$11,$12)',[
      d.person,f.scope,'dream',d.position,cosmeticSlots,d.template,d.text,d.text,original,embedding,embedding,'stub-bow-v1']);
    assert.equal((await db.query<{n:number}>("select count(*)::int n from scoring_jobs where entry_id=$1 and status='queued'",[d.id])).rows[0].n,0);
    const changed={...original,who_tags:['designer']} as LabelRow;changed.matching_fingerprint=fingerprint(changed);
    await db.query('select save_entry($1,$2,$3,$4::smallint,$5,$6,$7,$8,$9,$10,$11,$12)',[
      d.person,f.scope,'dream',d.position,{...(d.slots as object),who:{value:'designer',source:'typed'}},d.template,d.text,d.text,changed,embedding,embedding,'stub-bow-v1']);
    assert.equal((await db.query<{n:number}>("select count(*)::int n from scoring_jobs where entry_id=$1 and status='queued'",[d.id])).rows[0].n,1);
    await db.query('select delete_entry($1,$2)',[d.person,d.id]);
    assert.equal((await db.query<{n:number}>('select count(*)::int n from matches')).rows[0].n,1);
    await assert.rejects(db.query('delete from entry_versions where id=$1',[d.version]),/append-only/);
    await assert.rejects(db.query('update entry_labels set category=$1 where entry_version_id=$2',['advice',d.version]),/append-only/);
    await assert.rejects(db.query('delete from match_scores'),/append-only/);
    await db.query("select reserve_spend($1,'score','test',400)",[f.scope]);
    await assert.rejects(db.query("select reserve_spend($1,'score','test',101)",[f.scope]),/budget/);
    await assert.rejects(db.query('delete from ai_spend_ledger'),/append-only/);
    await db.query("update scoring_jobs set run_after=now()-interval '1 second' where status='queued'");
    const claimed=await db.query<{id:string;lease_token:string}>('select * from claim_scoring_job()');
    assert.equal(claimed.rows.length,1);
    await db.query("update scoring_jobs set locked_at=now()-interval '6 minutes' where id=$1",[claimed.rows[0].id]);
    await db.query('select * from claim_scoring_job()');
    assert.equal((await db.query<{n:number}>("select count(*)::int n from scoring_jobs where status='running' and locked_at<now()-interval '5 minutes'")).rows[0].n,0);
  }finally{await db.close();}
});
