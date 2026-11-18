import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
test('MVP gates preserve hard exclusions, soften labels, cap K and bound paid passes',async()=>{
 const db=await testDatabase();
 try{
 const f=await createFixture(db,8);
 const dream=f.rows.find(r=>r.side==='dream')!;
 // Deliberately remove compatibility. Candidates must remain eligible.
 await db.exec('delete from modality_compat; delete from category_adjacency;');
 let rows=await db.query<any>('select * from candidate_gives($1,100)',[dream.version]);
 assert.equal(rows.rows.length,21,'room K30 admits all21 other-person Gives');
 assert.ok(rows.rows.every(r=>r.parts.fit===0));
 assert.ok(rows.rows.every(r=>r.give_person_id!==dream.person));
 const selected=rows.rows[0].give_version_id;
 await db.query("update entries set state='paused' where current_version_id=$1",[selected]);
 rows=await db.query<any>('select * from candidate_gives($1)',[dream.version]);
 assert.ok(rows.rows.every(r=>r.give_version_id!==selected));
 const next=rows.rows[0].give_version_id;
 const nextRow=f.rows.find(r=>r.version===next)!;
 const relabeled=await db.query<any>('select relabel_entry($1,$2,$3) id',[nextRow.id,next,{...(nextRow.labels as object),capacity_n:1,proof_strength:nextRow.side==='dream'?null:2}]);
 await db.query('update entries set capacity_used=1 where id=$1',[nextRow.id]);
 rows=await db.query<any>('select * from candidate_gives($1)',[dream.version]);
 assert.ok(rows.rows.every(r=>r.give_version_id!==relabeled.rows[0].id));
 const geo=rows.rows[0].give_version_id;
 const geoRow=f.rows.find(r=>r.version===geo)!;
 const geoNew=await db.query<any>('select relabel_entry($1,$2,$3) id',[geoRow.id,geo,{...(geoRow.labels as object),remote_ok:false,geo:{region:'elsewhere'},proof_strength:geoRow.side==='dream'?null:2}]);
 const localDream=await db.query<any>('select relabel_entry($1,$2,$3) id',
   [dream.id,dream.version,{...(dream.labels as object),remote_ok:false,geo:{region:'home'},proof_strength:null}]);
 rows=await db.query<any>('select * from candidate_gives($1)',[localDream.rows[0].id]);
 assert.ok(rows.rows.every(r=>r.give_version_id!==geoNew.rows[0].id));
 await db.query("insert into qa_paid_passes(scope_id,campaign,pass_number) values($1,'test',1)",[f.scope]);
 await db.query("select reserve_spend($1,'label','gpt-5-mini-2025-08-07',39)",[f.scope]);
 await assert.rejects(db.query("select reserve_spend($1,'label','gpt-5-mini-2025-08-07',2)",[f.scope]),/budget/);
 }finally{await db.close();}
});
