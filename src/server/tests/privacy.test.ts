import assert from 'node:assert/strict';
import {test} from 'node:test';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';

test('private data stays within authorized organizations and direct client writes are denied',async()=>{
  const db=await testDatabase();
  try{
    const a=await createFixture(db,2),b=await createFixture(db,2);
    await db.exec('insert into auth.users(id,email) select id,email from people;update people set auth_user_id=id');
    const deleted=a.rows.find(r=>r.person===a.people[1]&&r.side==='give')!;
    const dream=a.rows.find(r=>r.person===a.people[1]&&r.side==='dream')!;
    const give=a.rows.find(r=>r.person===a.people[0]&&r.side==='give')!;
    await db.query("update entries set state='deleted' where id=$1",[deleted.id]);
    const match=(await db.query<{id:string}>(`insert into matches(scope_id,person_a,person_b,
      matched_dream_version_id,matched_give_version_id,accepted_by_organizer_id)
      values($1,least($2::uuid,$3::uuid),greatest($2::uuid,$3::uuid),$4,$5,$2) returning id`,
      [a.scope,a.people[0],a.people[1],dream.version,give.version])).rows[0].id;
    const signIn=async(person:string)=>{
      await db.exec('reset role');
      await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role','authenticated',false)",[person]);
      await db.exec('set role authenticated');
    };
    await signIn(a.people[0]);
    assert.equal((await db.query('select id from people')).rows.length,2);
    assert.equal((await db.query('select id from entries where scope_id=$1',[a.scope])).rows.length,11);
    assert.equal((await db.query('select id from entries where scope_id=$1',[b.scope])).rows.length,0);
    assert.equal((await db.query('select id from entry_versions where id=$1',[b.rows[0].version])).rows.length,0);
    assert.equal((await db.query('select id from entry_versions where id=$1',[deleted.version])).rows.length,0);
    await assert.rejects(db.query("update entries set state='deleted' where id=$1",[a.rows[0].id]),/permission denied/i);
    await assert.rejects(db.query('select id from ai_spend_ledger'),/permission denied/i);
    await assert.rejects(db.query('select entry_version_id from entry_embeddings'),/permission denied/i);

    await signIn(a.people[1]);
    assert.equal((await db.query('select id from people')).rows.length,1);
    assert.equal((await db.query('select id from entry_versions where id=$1',[deleted.version])).rows.length,1);
    assert.equal((await db.query('select id from matches where id=$1',[match])).rows.length,0,
      'pending participants use the consent-safe projection, not unredacted table rows');

    await signIn(b.people[0]);
    assert.equal((await db.query('select id from people where id=$1',[a.people[1]])).rows.length,0);
    assert.equal((await db.query('select id from matches where id=$1',[match])).rows.length,0);
    await assert.rejects(db.query('select read_capture_profile($1,$2)',[a.people[1],a.scope]),/Access denied/);

    await db.exec('reset role');
    await db.query('update scope_memberships set left_at=now() where person_id=$1 and scope_id=$2',[a.people[1],a.scope]);
    await signIn(a.people[1]);
    assert.equal((await db.query('select id from matches where id=$1',[match])).rows.length,0);

    await db.exec("reset role;set role anon");
    await assert.rejects(db.query('select id from people'),/permission denied/i);
    await assert.rejects(db.query('select id from matches'),/permission denied/i);
  }finally{
    await db.exec('reset role');
    await db.close();
  }
});
