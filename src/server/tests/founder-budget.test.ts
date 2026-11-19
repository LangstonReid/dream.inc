import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';

test('Founder dinner has one scoped50 pass and an atomic aggregate300 QA cap including all unknown liability',async()=>{
  const db=await testDatabase({skipMigrations:['20261117002200_mvp_d_organizer_status.sql','20261117002300_mvp_d_digest.sql',
    '20261119003700_membership_confirmation.sql','20261119003800_live_messaging.sql']});
 try{
  const f=await createFixture(db,2);
  const org='cca6663c-60fc-47d9-ab35-05b5c2ded94d',scope='23340cda-344b-46b5-a6c4-f07a28b33dac';
  const oldOrg='536a2929-8fc5-4d58-a0ab-147359fb69f6',oldScope='6a46bae6-f99c-4ae2-a6c2-3fece8e824d9';
  for(const [o,s] of [[org,scope],[oldOrg,oldScope]]){
   await db.query("insert into organizations(id,owner_id,name,ai_budget_cents) values($1,$2,'QA',300)",[o,f.people[0]]);
   await db.query("insert into scopes(id,kind,organization_id,name,labels) values($1,'organization',$2,'QA','{\"fixture\":\"test\"}')",[s,o]);
  }
  await db.exec("set request.jwt.claim.role='service_role'");
  await assert.rejects(db.query("select reserve_spend($1,'label','gpt-5-mini-2025-08-07',1)",[scope]),/authorized Founder dinner pass/);
  await assert.rejects(db.query("insert into qa_paid_passes(scope_id,campaign,pass_number,cap_cents) values($1,'unapproved',1,50)",[scope]),/cap_cents_check/);
  const defaults=await db.query<{cap_cents:string}>("insert into qa_paid_passes(scope_id,campaign,pass_number) values($1,'default',1) returning cap_cents",[f.scope]);
  assert.equal(Number(defaults.rows[0].cap_cents),40);
  await db.query(`insert into qa_paid_passes(id,scope_id,campaign,pass_number,cap_cents)
   values('dab21e6a-e5ab-4c68-a810-a2998fba53b4',$1,'founder-dinner-cp2-2026-11-18',1,50)`,[scope]);
  await db.query(`insert into ai_spend_ledger(scope_id,organization_id,kind,model,cents,reservation,created_at)
   values($1,$2,'label','gpt-5-mini-2025-08-07',69.775448,false,'2020-01-01'),
    ($1,$2,'label','gpt-5-mini-2025-08-07',6.397770,true,'2020-01-01')`,[oldScope,oldOrg]);
  await db.query("select reserve_spend($1,'label','gpt-5-mini-2025-08-07',49)",[scope]);
  await assert.rejects(db.query("select reserve_spend($1,'label','gpt-5-mini-2025-08-07',2)",[scope]),/budget/);
  await db.query(`insert into ai_spend_ledger(scope_id,organization_id,kind,model,cents)
   values($1,$2,'label','gpt-5-mini-2025-08-07',200)`,[oldScope,oldOrg]);
  await assert.rejects(db.query("select reserve_spend($1,'label','gpt-5-mini-2025-08-07',1)",[scope]),/aggregate QA cap/);
  assert.equal(Number((await db.query<{n:string}>('select count(*) n from ai_spend_ledger where scope_id=$1',[scope])).rows[0].n),1);
  assert.equal(Number((await db.query<{cents:string}>('select cents from ai_spend_ledger where organization_id=$1 and reservation',[oldOrg])).rows[0].cents),6.39777);
 }finally{await db.close();}
});
