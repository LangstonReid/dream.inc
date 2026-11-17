import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';

// Keep one PGlite lifecycle per process: Node 24 can crash while collecting
// WASM code when a closed database is replaced by another in the same file.
test('Stage A awards exactly half-domain credit for exact raw tag overlap',async()=>{
 const db=await testDatabase();
 try{
  const f=await createFixture(db,6);
  let dream:any,candidate:any;
  for(const row of f.rows.filter(r=>r.side==='dream')){
   const q=await db.query<{give_version_id:string}>('select * from candidate_gives($1)',[row.version]);
   if(q.rows.length){dream=row;candidate=q.rows[0];break;}
  }
  assert.ok(candidate);
  const give=f.rows.find(r=>r.version===candidate.give_version_id)!;
  const ids:string[]=[];
  for(const row of [dream,give]){
   const q=await db.query<{id:string}>('select relabel_entry($1,$2,$3) id',
    [row.id,row.version,{...row.labels,proof_strength:row.side==='dream'?null:2,tags_raw:['reef restoration']}]);
   ids.push(q.rows[0].id);
  }
  const result=await db.query<{parts:{raw_tags:number}}>('select parts from candidate_gives($1) where give_version_id=$2',ids);
  assert.equal(Number(result.rows[0].parts.raw_tags),7.5);
 }finally{await db.close();}
});
