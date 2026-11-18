import assert from 'node:assert/strict';
import {test} from 'node:test';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';

interface Card {
  person_a:string;person_b:string;headline_score:number;organizer_status:string;filled:boolean;match_id?:string;
}
test('CP-D organizer persisted statuses, saved bands, floor and authorization (offline)',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,9);
    const [host,a,...others]=f.people;
    await db.query(`insert into events(legacy_id,organization_id,owner_id,token,name,presentation)
      values('cp-d-event',$1,$2,'cp-d-event','Organizer fixture','{"strictness":75}')`,[f.org,host]);
    await db.query("update scopes set event_id=(select id from events where legacy_id='cp-d-event') where id=$1",[f.scope]);
    const scores=[90,75,60,59,50,49,40];
    for(const [i,b] of others.entries()){
      const d=f.rows.find(r=>r.person===a&&r.side==='dream'&&r.position===1)!;
      const g=f.rows.find(r=>r.person===b&&r.side==='give'&&r.position===1)!;
      await db.query(`insert into match_scores(scope_id,dream_version_id,give_version_id,prescore,llm_score,dims,reason,scorer_version)
        values($1,$2,$3,$4::numeric::int,$4::numeric::int,jsonb_build_object('direct',$4::numeric/10,'indirect',$4::numeric/10,'velocity',$4::numeric/10,'context',$4::numeric/10,'actionability',$4::numeric/10),'A shared community interest',1)`,[f.scope,d.version,g.version,scores[i]]);
    }
    await db.query('select recompute_scope_pairs($1)',[f.scope]);
    const read=async(band=75,actor=host)=>(await db.query<{card:Card}>(
      'select organizer_match_cards($1,$2,$3) card',[actor,f.scope,band])).rows.map(r=>r.card);
    const saveBand=(band:number)=>db.query("update events set presentation=jsonb_build_object('strictness',$1::integer) where legacy_id='cp-d-event'",[band]);
    const rank=(cards:Card[])=>cards.filter(c=>c.organizer_status==='Suggested').map(c=>[c.headline_score,c.filled]);
    assert.deepEqual(rank(await read(50)),[[90,false],[75,false],[60,true]],'saved 75 wins over submitted 50, top three floor');
    await saveBand(60);
    assert.deepEqual(rank(await read(75)),[[90,false],[75,false],[60,false]]);
    await saveBand(50);
    assert.deepEqual(rank(await read()),[[90,false],[75,false],[60,false],[59,false],[50,false]],'inclusive 50, no low filler above three');
    await assert.rejects(read(61),/Strictness/);
    await assert.rejects(read(75,a),/Organizer access/);
    await db.exec('set role authenticated');
    await assert.rejects(read(),/permission denied/);
    await db.exec('reset role');
    await db.exec("select set_config('request.jwt.claim.role','authenticated',false)");
    await assert.rejects(read(),/Access denied/);
    await db.exec("select set_config('request.jwt.claim.role','service_role',false)");
    const accept=async(b:string)=>(await db.query<{id:string}>(
      "select pair_action($1,$2,$3,$4,'accept') id",[host,f.scope,a,b])).rows[0].id;
    const respond=(actor:string,id:string,yes:boolean)=>db.query('select respond_to_match($1,$2,$3)',[actor,id,yes]);
    const cardFor=async(b:string)=>(await read()).find(c=>[c.person_a,c.person_b].includes(b))!;
    const id=await accept(others[0]);
    assert.equal((await cardFor(others[0])).organizer_status,'Intro sent');
    await respond(a,id,true);
    assert.equal((await cardFor(others[0])).organizer_status,'One said yes');
    await respond(others[0],id,true);
    assert.equal((await cardFor(others[0])).organizer_status,'Introduced');
    const declined=await accept(others[1]);
    await respond(a,declined,true);
    await respond(others[1],declined,false);
    assert.equal((await cardFor(others[1])).organizer_status,'Passed','decline overrides existing yes');
    await db.query("select pair_action($1,$2,$3,$4,'skip')",[host,f.scope,a,others[2]]);
    assert.equal((await cardFor(others[2])).organizer_status,'Passed','organizer skip is persisted');
    await saveBand(75);
    assert.deepEqual(rank(await read()),[[59,true],[50,true],[49,true]],'decided cards do not consume suggestion floor');
    assert.equal((await cardFor(others[0])).organizer_status,'Introduced','band changes retain durable introductions');
    await db.query("update pair_scores set status='stale' where scope_id=$1 and person_a=least($2::uuid,$3::uuid) and person_b=greatest($2::uuid,$3::uuid)",[f.scope,a,others[3]]);
    await db.query("update pair_scores set status='withdrawn' where scope_id=$1 and person_a=least($2::uuid,$3::uuid) and person_b=greatest($2::uuid,$3::uuid)",[f.scope,a,others[4]]);
    assert.deepEqual(rank(await read()),[[49,true],[40,true]],'fewer than three available, no stale or withdrawn filler');
    const other=await createFixture(db,2);
    await assert.rejects(db.query('select organizer_match_cards($1,$2,75)',[host,other.scope]),/Organizer access/);
    await db.query('update scope_memberships set left_at=now() where scope_id=$1 and person_id=$2',[f.scope,host]);
    await assert.rejects(read(),/Organizer access/);
  }finally{await db.close();}
});
