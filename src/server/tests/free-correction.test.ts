import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
import {validateScoreBatch} from '../ai/scoring-validation.js';

test('free correction preserves raw totals and archived scores, derives every current score and cleans reasons',async()=>{
 const db=await testDatabase({skipMigrations:['20261118003000_derived_scores_and_scope_k.sql','20261118003100_separate_corrective_caps.sql']});
 try{
  const f=await createFixture(db,2),d=f.rows.find(r=>r.side==='dream')!;
  const gives=f.rows.filter(r=>r.side==='give'&&r.person!==d.person).slice(0,2);
  for(const [i,g] of gives.entries())await db.query(`insert into match_scores(scope_id,dream_version_id,give_version_id,prescore,llm_score,dims,reason,scorer_version,status)
   values($1,$2,$3,50,43,'{"direct":9,"indirect":9,"velocity":9,"context":9,"actionability":9}',$4,1,$5)`,
   [f.scope,d.version,g.version,'full\u2014reason',i?'superseded':'current']);
  await db.exec(await readFile(new URL('../../../supabase/migrations/20261118003000_derived_scores_and_scope_k.sql',import.meta.url),'utf8'));
  const rows=(await db.query<any>('select * from match_scores order by status')).rows;
  assert.equal(rows[0].llm_score,90);assert.equal(rows[0].provider_total,43);assert.equal(rows[0].reason,'full-reason');
  assert.equal(rows[1].llm_score,43);assert.equal(rows[1].provider_total,43);assert.equal(rows[1].reason,'full\u2014reason');
  await assert.rejects(db.query('update match_scores set provider_total=99 where id=$1',[rows[0].id]),/immutable/);
  for(const [dims,expected] of [
   [{direct:0,indirect:0,velocity:0,context:0,actionability:0},0],
   [{direct:.25,indirect:.25,velocity:.25,context:.25,actionability:.25},3],
   [{direct:100,indirect:0,velocity:0,context:0,actionability:0},100],
  ] as const)assert.equal((await db.query<{n:number}>('select score_total_from_dims($1) n',[dims])).rows[0].n,expected);
  await assert.rejects(db.query('select score_total_from_dims($1)',[{}]),/Invalid score dimensions/);
 }finally{await db.close();}
});

test('K follows completed active members:99=>30,100=>15; old caller literal15 cannot silently truncate',async()=>{
 const db=await testDatabase();
 try{
  const f=await createFixture(db,12),d=f.rows.find(r=>r.side==='dream')!;
  assert.equal((await db.query('select * from candidate_gives($1,15)',[d.version])).rows.length,30);
  await db.query(`with people_inserted as (
   insert into people(id,email,display_name) select id,id::text||'@k.invalid','K boundary'
    from (select gen_random_uuid() id from generate_series(1,88)) x returning id)
   insert into scope_memberships(scope_id,person_id,onboarding_completed_at) select $1,id,now() from people_inserted`,[f.scope]);
  assert.equal((await db.query('select * from candidate_gives($1,30)',[d.version])).rows.length,15);
  await db.query("update scope_memberships set left_at=now() where scope_id=$1 and person_id=(select person_id from scope_memberships where scope_id=$1 limit 1)",[f.scope]);
  assert.equal((await db.query<{n:number}>('select candidate_scope_limit($1) n',[f.scope])).rows[0].n,30);
  const compat=(await db.query<{weight:string}>("select weight from modality_compat where (dream_modality,give_modality) in (('work','conversation'),('conversation','work'))")).rows;
  assert.equal(compat.length,2);assert.ok(compat.every(r=>Number(r.weight)===.7));
 }finally{await db.close();}
});

test('reason cleanup changes only em dash punctuation and keeps the full20-word reason',()=>{
 const reason=Array.from({length:20},(_,i)=>i===3?'word\u2014word':`word${i}`).join(' ');
 const rows=validateScoreBatch([{candidateId:'x',dims:{direct:9,indirect:9,velocity:9,context:9,actionability:9},total:43,reason}],['x']);
 assert.equal(rows[0].reason,reason.replaceAll('\u2014','-'));assert.equal(rows[0].reason.split(' ').length,20);
});

test('prepared corrective runner refuses unapproved execution before any network request',()=>{
 const script=fileURLToPath(new URL('../../../scripts/founder-dinner-corrective-run.ts',import.meta.url));
 const result=spawnSync(process.execPath,['--import','tsx','--import',
  'data:text/javascript,globalThis.fetch=async()=>{throw new Error("OFFLINE_NETWORK_BLOCKED")}',script],
  {encoding:'utf8',env:{...process.env,OPENAI_API_KEY:'',SUPABASE_URL:'',SUPABASE_SERVICE_ROLE_KEY:''}});
 assert.equal(result.status,1);
 assert.match(result.stderr,/Paid execution disabled/);
 assert.doesNotMatch(result.stderr,/OFFLINE_NETWORK_BLOCKED/);
});

test('corrective label5 and score25 caps are independent of old46.964649 and retain unknown reservations',async()=>{
 const db=await testDatabase();
 try{
  const f=await createFixture(db,2),scope='23340cda-344b-46b5-a6c4-f07a28b33dac',org='cca6663c-60fc-47d9-ab35-05b5c2ded94d';
  await db.query("insert into organizations(id,owner_id,name,ai_budget_cents) values($1,$2,'Founder dinner QA',300)",[org,f.people[0]]);
  await db.query("insert into scopes(id,kind,organization_id,name,labels) values($1,'organization',$2,'Founder dinner QA','{\"fixture\":\"founder-dinner-v1\"}')",[scope,org]);
  await db.query(`insert into qa_paid_passes(id,scope_id,campaign,pass_number,cap_cents,closed_at)
   values('dab21e6a-e5ab-4c68-a810-a2998fba53b4',$1,'founder-dinner-cp2-2026-11-18',1,50,now())`,[scope]);
  await db.query(`insert into ai_spend_ledger(scope_id,organization_id,kind,model,cents)
   values($1,$2,'score','gpt-5-mini-2025-08-07',46.964649)`,[scope,org]);
  await db.exec("set request.jwt.claim.role='service_role'");
  const label=(await db.query<{id:string}>("insert into qa_corrective_authorizations(scope_id,stage,cap_cents) values($1,'label12',5) returning id",[scope])).rows[0].id;
  await assert.rejects(db.query("select reserve_spend($1,'label','gpt-5-mini-2025-08-07',1)",[scope]),/budget/);
  await db.query('update qa_corrective_authorizations set started_at=now(),closed_at=null where id=$1',[label]);
  await db.query("select reserve_spend($1,'label','gpt-5-mini-2025-08-07',5)",[scope]);
  await assert.rejects(db.query("select reserve_spend($1,'label','gpt-5-mini-2025-08-07',.01)",[scope]),/independent corrective cap/);
  await assert.rejects(db.query("select reserve_spend($1,'score','gpt-5-mini-2025-08-07',1)",[scope]),/stage\/kind mismatch/);
  await db.query('update qa_corrective_authorizations set closed_at=now() where id=$1',[label]);
  const score=(await db.query<{id:string}>("insert into qa_corrective_authorizations(scope_id,stage,cap_cents,started_at,closed_at) values($1,'score_new',25,now(),null) returning id",[scope])).rows[0].id;
  await db.query("select reserve_spend($1,'score','gpt-5-mini-2025-08-07',24)",[scope]);
  await assert.rejects(db.query("select reserve_spend($1,'score','gpt-5-mini-2025-08-07',2)",[scope]),/independent corrective cap/);
  assert.equal(Number((await db.query<{n:string}>('select corrective_committed($1) n',[label])).rows[0].n),5);
  assert.equal(Number((await db.query<{n:string}>('select corrective_committed($1) n',[score])).rows[0].n),24);
  await db.query(`insert into ai_spend_ledger(scope_id,organization_id,kind,model,cents)
   values($1,$2,'label','gpt-5-mini-2025-08-07',225)`,[scope,org]);
  await assert.rejects(db.query("select reserve_spend($1,'score','gpt-5-mini-2025-08-07',1)",[scope]),/aggregate QA cap/);
  assert.ok((await db.query<{closed:boolean}>("select closed_at is not null closed from qa_paid_passes where scope_id=$1",[scope])).rows[0].closed);
 }finally{await db.close();}
});
