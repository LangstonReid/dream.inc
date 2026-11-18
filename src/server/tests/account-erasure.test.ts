import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';

test('account deletion erases history and derivatives while keeping an anonymous match',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,3);
    const person=f.people[1],other=f.people[2];
    const d=f.rows.find(r=>r.person===person&&r.side==='dream')!;
    const g=f.rows.find(r=>r.person===other&&r.side==='give')!;
    await db.query(`insert into match_scores(scope_id,dream_version_id,give_version_id,prescore,llm_score,dims,scorer_version)
      values($1,$2,$3,90,90,'{"direct":9,"indirect":9,"velocity":9,"context":9,"actionability":9}',1)`,[f.scope,d.version,g.version]);
    await db.query('select recompute_scope_pairs($1)',[f.scope]);
    const match=(await db.query<{id:string}>("select pair_action($1,$2,$3,$4,'accept') id",[f.people[0],f.scope,person,other])).rows[0].id;
    await db.query('update matches set intro_text=$1,outcome_note=$1 where id=$2',['Identifying text',match]);
    await db.query("insert into auth.users(id,email) values($1,'person@test.invalid')",[person]);
    await db.query('update people set auth_user_id=$1 where id=$1',[person]);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[person]);
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select dream_private.erase_person_history($1)',[person]),/permission denied/);
    await db.query('select dream_delete_account()');
    await db.exec('reset role');
    for(const table of ['entries','scope_memberships']){
      assert.equal((await db.query<{n:number}>(`select count(*)::int n from ${table} where person_id=$1`,[person])).rows[0].n,0);
    }
    assert.equal((await db.query('select 1 from entry_versions where id=$1',[d.version])).rows.length,0);
    assert.equal((await db.query('select 1 from entry_labels where entry_version_id=$1',[d.version])).rows.length,0);
    assert.equal((await db.query('select 1 from entry_embeddings where entry_version_id=$1',[d.version])).rows.length,0);
    assert.equal((await db.query('select 1 from match_scores where dream_version_id=$1 or give_version_id=$1',[d.version])).rows.length,0);
    assert.equal((await db.query('select 1 from auth.users where id=$1',[person])).rows.length,0);
    const m=(await db.query<any>('select * from matches where id=$1',[match])).rows[0];
    assert.ok(m.anonymized_at);assert.equal(m.intro_text,null);assert.equal(m.matched_dream_version_id,null);
    const p=(await db.query<any>('select * from people where id=$1',[person])).rows[0];
    assert.equal(p.first_name,'');assert.equal(p.auth_user_id,null);assert.match(p.email,/@deleted.invalid$/);
    assert.equal((await db.query('select 1 from entry_versions where id=$1',[g.version])).rows.length,1);
    await assert.rejects(db.query('delete from entry_versions where id=$1',[g.version]),/append-only/);
  }finally{await db.close();}
});
