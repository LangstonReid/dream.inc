import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
import {scoringCandidatePayload,structuredBody,MIRROR_SCORING_INSTRUCTION} from '../ai/openai.js';
import {CLASSIFIER_PROMPT} from '../labeling/classifier.js';
import {LABEL_MODEL} from '../ai/models.js';

test('Phase 1 mirrors require a positive explicit directed Dream edge even at cosine one',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,3);
    const source=f.rows.find(r=>r.person===f.people[0]&&r.side==='dream')!;
    const mirror=f.rows.find(r=>r.person===f.people[1]&&r.side==='dream')!;
    const give=f.rows.find(r=>r.person===f.people[2]&&r.side==='give')!;
    await db.query("update entries set state='paused' where scope_id=$1 and id<>all($2::uuid[])",
      [f.scope,[source.id,mirror.id,give.id]]);
    const relabel=async(row:typeof source,category:string)=>{
      const value=(await db.query<{id:string}>('select relabel_entry($1,$2,$3) id',[row.id,row.version,
        {...row.labels as object,category,remote_ok:true,geo:null,proof_strength:row.side==='dream'?null:2}])).rows[0].id;
      row.version=value;
    };
    await relabel(source,'hiring');await relabel(mirror,'job');await relabel(give,'customers');
    const vector=(index:number)=>JSON.stringify(Array.from({length:1536},(_,i)=>i===index?1:0));
    await db.query("update entry_embeddings set embedding=$1::extensions.vector where kind='counterpart'",[vector(0)]);
    await db.query("update entry_embeddings set embedding=$1::extensions.vector where kind='counterpart' and entry_version_id=$2",
      [vector(1),give.version]);
    await db.exec('delete from category_adjacency; delete from modality_compat;');
    const read=async()=>(await db.query<{give_version_id:string;parts:{mirror:boolean;cosine:number;semantic_override:boolean;counter_side:string}}>(
      'select * from candidate_gives($1,15)',[source.version])).rows;
    let rows=await read();
    assert.deepEqual(rows.map(r=>r.give_version_id),[give.version],
      'Give recall stays label-soft even with cosine zero; identical mirror is not a bypass');
    await db.query("update entry_embeddings set embedding=$1::extensions.vector where kind='counterpart' and entry_version_id=$2",
      [vector(0),give.version]);
    assert.equal((await read()).find(r=>r.give_version_id===give.version)!.parts.semantic_override,true,
      'the high-cosine override remains available for an actual Give');
    await db.exec(`insert into category_adjacency(dream_category,give_category,counter_side,weight,note) values
      ('hiring','job','give',1,'Give edge is not a mirror edge'),
      ('job','hiring','dream',1,'Reverse direction is not permission'),
      ('hiring','job','dream',0,'Zero edge is not permission')`);
    rows=await read();assert.ok(!rows.some(r=>r.give_version_id===mirror.version));
    await db.exec("update category_adjacency set weight=.6 where dream_category='hiring' and give_category='job' and counter_side='dream'");
    rows=await read();
    const admitted=rows.find(r=>r.give_version_id===mirror.version)!;
    assert.ok(admitted);assert.equal(admitted.parts.mirror,true);assert.equal(admitted.parts.counter_side,'dream');
    assert.ok(admitted.parts.cosine>.999);assert.equal(admitted.parts.semantic_override,false);
    await db.query("update entries set state='paused' where id=$1",[mirror.id]);
    assert.ok(!(await read()).some(r=>r.give_version_id===mirror.version),'inactive remains excluded');
  }finally{await db.close();}
});

test('Phase 1 geography filters local pairs only when both regions are present',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,2);
    const d=f.rows.find(r=>r.person===f.people[0]&&r.side==='dream')!;
    const g=f.rows.find(r=>r.person===f.people[1]&&r.side==='give')!;
    await db.query("update entries set state='paused' where scope_id=$1 and id<>all($2::uuid[])",[f.scope,[d.id,g.id]]);
    const cases=[
      {dr:true,gr:true,dregion:'west',gregion:'east',allowed:true},
      {dr:false,gr:false,dregion:'west',gregion:'east',allowed:false},
      {dr:false,gr:true,dregion:'west',gregion:'east',allowed:false},
      {dr:true,gr:false,dregion:'west',gregion:'east',allowed:false},
      {dr:false,gr:false,dregion:'west',gregion:'west',allowed:true},
      {dr:false,gr:false,dregion:null,gregion:'east',allowed:true},
      {dr:false,gr:false,dregion:'west',gregion:null,allowed:true},
      {dr:false,gr:false,dregion:null,gregion:null,allowed:true},
      {dr:false,gr:false,dregion:'  ',gregion:'east',allowed:true},
    ];
    for(const c of cases){
      for(const [row,remote,region] of [[d,c.dr,c.dregion],[g,c.gr,c.gregion]] as const){
        row.version=(await db.query<{id:string}>('select relabel_entry($1,$2,$3) id',[row.id,row.version,
          {...row.labels as object,remote_ok:remote,geo:region===null?null:{region},
            proof_strength:row.side==='dream'?null:2}])).rows[0].id;
      }
      const rows=(await db.query<{give_version_id:string}>('select * from candidate_gives($1)',[d.version])).rows;
      assert.equal(rows.some(r=>r.give_version_id===g.version),c.allowed,JSON.stringify(c));
    }
  }finally{await db.close();}
});

test('Phase 1 payload and authorized prompt delta distinguish complementary asks from shared third-party demand',async()=>{
  const mirror=scoringCandidatePayload({candidateId:'id',text:'Want pilot customers',prescore:80,parts:{mirror:true}},'c0');
  assert.equal(mirror.counterpart_kind,"another person's ask");assert.equal(mirror.counterpart_side,'dream');
  const give=scoringCandidatePayload({candidateId:'id2',text:'Offer paid pilot',prescore:80,parts:{mirror:false}},'c1');
  assert.equal(give.counterpart_kind,'an offer');assert.equal(give.counterpart_side,'give');
  const retry=scoringCandidatePayload({candidateId:'id',text:'Want a job',prescore:50,parts:{counter_side:'dream'}},'c0');
  assert.equal(retry.counterpart_side,'dream','persisted retry metadata also retains the distinction');
  assert.match(MIRROR_SCORING_INSTRUCTION,/Score 0 to 10/);
  assert.match(MIRROR_SCORING_INSTRUCTION,/complementary roles/);
  assert.match(MIRROR_SCORING_INSTRUCTION,/both seeking pilot customers/);
  const score=structuredBody('score',{}, {},8192),why=structuredBody('why',{}, {},8192);
  assert.equal(score.messages[0].content,`${why.messages[0].content}\n${MIRROR_SCORING_INSTRUCTION}`);
  assert.ok(!why.messages[0].content.includes(MIRROR_SCORING_INSTRUCTION),'introduction prompt is unchanged');
  assert.equal(LABEL_MODEL,'gpt-5-mini-2025-08-07');
  assert.ok(CLASSIFIER_PROMPT.includes('who_for_tags is the kind of person who would ask for this Give. It is never the topic of the work and never the people being supplied or recruited.'));
  for(const phrase of ['Paid pilot or purchase','Partnering.','One deliverable.','Slot or venue.'])assert.ok(CLASSIFIER_PROMPT.includes(phrase));
  const old=await readFile(new URL('../../../supabase/migrations/20261117001900_mvp_a_candidate_recall.sql',import.meta.url),'utf8');
  const current=await readFile(new URL('../../../supabase/migrations/20261118002800_phase1_mirror_and_geo.sql',import.meta.url),'utf8');
  const math=(s:string)=>s.match(/select e\.\*,greatest[\s\S]*?from eligible e/)![0].replace(/\s+/g,' ');
  assert.equal(math(current),math(old),'all Stage A prescore coefficients and proof/urgency math remain identical');
});
