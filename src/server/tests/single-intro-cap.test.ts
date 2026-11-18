import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
test('one introduction has a separate3-cent cap, exact match guard and retained unknown reservations',async()=>{
 const db=await testDatabase();
 try{
  const f=await createFixture(db,2),scope='23340cda-344b-46b5-a6c4-f07a28b33dac',
   org='cca6663c-60fc-47d9-ab35-05b5c2ded94d',match='7d7701fe-f981-4838-b1f6-56883a6068c8';
  await db.query("insert into organizations(id,owner_id,name,ai_budget_cents) values($1,$2,'Founder QA',300)",[org,f.people[0]]);
  await db.query(`insert into scopes(id,kind,organization_id,name,labels,matching_paused)
   values($1,'organization',$2,'Founder QA','{"fixture":"founder-dinner-v1"}',true)`,[scope,org]);
  const [a,b]=[...f.people].sort(),d=f.rows.find(r=>r.side==='dream')!,g=f.rows.find(r=>r.side==='give')!;
  await db.query(`insert into matches(id,scope_id,person_a,person_b,matched_dream_version_id,matched_give_version_id,accepted_by_organizer_id)
   values($1,$2,$3,$4,$5,$6,$3)`,[match,scope,a,b,d.version,g.version]);
  await db.exec("set request.jwt.claim.role='service_role'");
  const permit=(await db.query<{id:string}>(`insert into qa_single_intro_authorizations(scope_id,match_id,started_at,closed_at)
   values($1,$2,now(),null) returning id`,[scope,match])).rows[0].id;
  await assert.rejects(db.query("select reserve_spend($1,'why','gpt-5-mini-2025-08-07',1)",[scope]),/identity or kind/);
  await db.query('update matches set intro_claimed_at=now() where id=$1',[match]);
  await assert.rejects(db.query("select reserve_spend($1,'score','gpt-5-mini-2025-08-07',1)",[scope]),/identity or kind/);
  const rid=(await db.query<{id:string}>("select reserve_spend($1,'why','gpt-5-mini-2025-08-07',3) id",[scope])).rows[0].id;
  assert.equal(Number((await db.query<any>('select single_intro_committed($1) n',[permit])).rows[0].n),3);
  await assert.rejects(db.query("select reserve_spend($1,'why','gpt-5-mini-2025-08-07',.001)",[scope]),/single introduction cap/);
  await db.query('select settle_spend($1,100,100,0)',[rid]);
  assert.ok(Number((await db.query<any>('select single_intro_committed($1) n',[permit])).rows[0].n)<3);
  await db.query("update matches set intro_text='Approved explanation' where id=$1",[match]);
  await assert.rejects(db.query("select reserve_spend($1,'why','gpt-5-mini-2025-08-07',1)",[scope]),/identity or kind/);
  await db.query('update qa_single_intro_authorizations set closed_at=now() where id=$1',[permit]);
  await assert.rejects(db.query("select reserve_spend($1,'why','gpt-5-mini-2025-08-07',1)",[scope]),/authorized Founder/);
  await db.exec('set role authenticated');
  await assert.rejects(db.query('select * from qa_single_intro_authorizations'),/permission denied/);
 }finally{await db.close();}
});
