import assert from 'node:assert/strict';
import {testDatabase} from '../data/test-database.js';
import {createFixture,scoreFixture} from '../data/synthetic-fixtures.js';
import {providerMode} from '../config.js';
const db=await testDatabase();
const peopleCount=process.argv.includes('--3000')?1000:300;
try {
  const fixture=await createFixture(db,peopleCount);
  process.stdout.write(`Created isolated ${peopleCount}-person fixture with ${peopleCount*3} dreams and ${peopleCount*3} gives.\n`);
  assert.equal(fixture.rows.length,peopleCount*6);
  const counts=await db.query<{versions:number;labels:number;embeddings:number}>('select (select count(*) from entry_versions)::int versions,(select count(*) from entry_labels)::int labels,(select count(*) from entry_embeddings)::int embeddings');
  assert.deepEqual(counts.rows[0],{versions:peopleCount*6,labels:peopleCount*6,embeddings:peopleCount*12});
  if(peopleCount===300){
    await scoreFixture(db,fixture.scope);
    process.stdout.write('Computed deterministic scores and pair rankings.\n');
  }
  const dream=String(fixture.rows.find(r=>r.side==='dream')!.version);
  await db.query('select * from candidate_gives($1,15)',[dream]);
  const started=performance.now();await db.query('select * from candidate_gives($1,15)',[dream]);
  const candidateMs=performance.now()-started;
  const t=performance.now();
  await db.query("select * from pair_scores where scope_id=$1 and status in ('new','seen') and headline_score>=50 order by headline_score desc limit 200",[fixture.scope]);
  const organizerMs=performance.now()-t;
  assert.ok(candidateMs<50,`Candidate lookup ${candidateMs.toFixed(1)}ms exceeded 50ms`);
  assert.ok(organizerMs<200,`Organizer lookup ${organizerMs.toFixed(1)}ms exceeded 200ms`);
  assert.throws(()=>providerMode({AI_PROVIDER:'openai'}),/OPENAI_API_KEY/);
  process.stdout.write(JSON.stringify({people:peopleCount,dreams:peopleCount*3,gives:peopleCount*3,...counts.rows[0],candidateMs,
    organizerMs:peopleCount===300?organizerMs:null,environment:'isolated PostgreSQL/WASM; not a hosted Supabase latency guarantee'})+'\n');
}finally{await db.close();}
