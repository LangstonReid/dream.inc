import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
import {introResponseSchema} from '../data/capture.js';

interface Projection {
  id:string;name:string;mine:string;theirs:string;accepted:boolean;declined:boolean;unlocked:boolean;
  email:string|null;links:Record<string,string>;host:string;explanation:string;
}

test('CP-B consent, immutable versions, privacy, capacity and action boundary (one isolated lifecycle)',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,5);
    const [host,a,b,outsider,c]=f.people;
    await db.query(`insert into events(legacy_id,organization_id,owner_id,token,name,presentation)
      values('cp-b-event',$1,$2,'cp-b-event','Consent test','{"host":"Test Host"}')`,[f.org,host]);
    await db.query("update scopes set event_id=(select id from events where legacy_id='cp-b-event') where id=$1",[f.scope]);
    await db.query("update people set first_name='First',last_name='PrivateSurname' where id=any($1::uuid[])",[[a,b,c]]);
    await db.query(`update scope_memberships set profile_settings='{"profile":{"linkedin":"https://linkedin.com/in/shared",
      "links":{"website":"https://shared.invalid","youtube":"https://hidden.invalid"},
      "visibility":{"linkedin":true,"website":true,"youtube":false}}}' where scope_id=$1`,[f.scope]);
    const makeMatch=async(dreamer:string,giver:string,position=1)=>{
      const d=f.rows.find(r=>r.person===dreamer&&r.side==='dream'&&r.position===position)!;
      const g=f.rows.find(r=>r.person===giver&&r.side==='give'&&r.position===position)!;
      await db.query(`insert into match_scores(scope_id,dream_version_id,give_version_id,prescore,llm_score,dims,reason,scorer_version)
        values($1,$2,$3,90,90,'{"direct":9,"indirect":9,"velocity":9,"context":9,"actionability":9}','A specific shared reason',1)`,[f.scope,d.version,g.version]);
      await db.query('select recompute_scope_pairs($1)',[f.scope]);
      const args=[host,f.scope,dreamer,giver];
      const id=(await db.query<{id:string}>("select pair_action($1,$2,$3,$4,'accept') id",args)).rows[0].id;
      return {id,d,g,args};
    };
    const read=async(actor:string)=>(await db.query<{data:Projection[]}>('select attendee_intro_matches($1) data',[actor])).rows[0].data;
    const inbox=async(actor:string)=>(await db.query<{data:{threads:{id:string;name:string;status:string;declined:boolean;messages:unknown[]}[]}}>(
      "select communicate($1,'inbox') data",[actor])).rows[0].data.threads;
    const respond=(actor:string,id:string,accept:boolean)=>db.query('select respond_to_match($1,$2,$3)',[actor,id,accept]);
    const capacity=async(id:unknown)=>(await db.query<{n:number}>('select capacity_used n from entries where id=$1',[id])).rows[0].n;
    const m=await makeMatch(a,b);
    await db.query('insert into auth.users(id,email) values($1,$2),($3,$4),($5,$6)',
      [a,`${a}@synthetic.invalid`,b,`${b}@synthetic.invalid`,host,`${host}@synthetic.invalid`]);
    await db.query('update people set auth_user_id=id where id=any($1::uuid[])',[[a,b,host]]);
    const directMatch=async(actor:string)=>{
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor]);
      await db.exec('set role authenticated');
      try{return (await db.query('select intro_text from public.matches where id=$1',[m.id])).rows;}
      finally{await db.exec('reset role');}
    };
    assert.equal(await capacity(m.g.id),0,'organizer acceptance must not consume capacity');
    const stored=(await db.query<{matched_dream_version_id:string;matched_give_version_id:string}>('select * from matches where id=$1',[m.id])).rows[0];
    assert.equal(stored.matched_dream_version_id,m.d.version);
    assert.equal(stored.matched_give_version_id,m.g.version);
    assert.equal((await db.query<{id:string}>("select pair_action($1,$2,$3,$4,'accept') id",m.args)).rows[0].id,m.id);
    assert.equal((await read(outsider)).length,0);
    assert.equal((await inbox(outsider)).length,0);
    assert.equal((await db.query('select * from claim_pending_intros($1,$2)',[f.scope,m.id])).rows.length,1);
    assert.equal((await db.query('select * from claim_pending_intros($1,$2)',[f.scope,m.id])).rows.length,0,'one intro lease across inline and worker paths');
    assert.equal((await db.query("select id from scoring_jobs where scope_id=$1 and reason='intro lease retry' and status='queued' and run_after>now()",[f.scope])).rows.length,1,'busy intro retains a durable retry');
    await db.query("update matches set intro_claimed_at=now()-interval '11 minutes' where id=$1",[m.id]);
    assert.equal((await db.query('select * from claim_pending_intros($1,$2)',[f.scope,m.id])).rows.length,1,'expired claim can recover');
    const privateReason='First PrivateSurname contact person@example.com https://profile.invalid/member +1 (213) 555-0100';
    await db.query("update matches set intro_text=$2 where id=$1",[m.id,privateReason]);
    for(const actor of [a,b])assert.deepEqual(await directMatch(actor),[],'pending raw match row is hidden under participant JWT claims');
    assert.deepEqual(await directMatch(host),[{intro_text:privateReason}],'organizer retains authorized raw match access');
    assert.equal((await db.query('select * from claim_pending_intros($1,$2)',[f.scope,m.id])).rows.length,0,'persisted intro is never claimed again');
    for(const actor of [a,b]){
      const row=(await read(actor))[0];
      assert.equal(row.name,'First');
      assert.equal(row.theirs,'');
      assert.equal(row.email,null);
      assert.deepEqual(row.links,{});
      assert.equal(row.mine,actor===a?m.d.text:m.g.text);
      for(const value of ['PrivateSurname','person@example.com','profile.invalid','555-0100'])
        assert.equal(row.explanation.includes(value),false,'pending saved reason cannot bypass contact privacy');
      assert.equal(row.unlocked,false);
      const thread=(await inbox(actor)).find(t=>t.id===m.id)!;
      assert.equal(thread.name,'First','alternate inbox also hides pending surnames');
      assert.deepEqual(thread.messages,[]);
      for(const value of ['PrivateSurname','person@example.com','profile.invalid','555-0100'])
        assert.equal(JSON.stringify(thread).includes(value),false,'pending inbox reason cannot bypass contact privacy');
      for(const privateValue of ['PrivateSurname','@synthetic.invalid','shared.invalid','hidden.invalid','linkedin.com']){
        assert.equal(JSON.stringify(thread).includes(privateValue),false,'pending inbox has no contact or shared-link leakage');
      }
    }
    await assert.rejects(respond(outsider,m.id,true),/Access denied/);
    await assert.rejects(respond(outsider,m.id,false),/Access denied/);
    await respond(a,m.id,true);
    for(const actor of [a,b])assert.deepEqual(await directMatch(actor),[],'one yes cannot expose raw reason through a direct SELECT');
    assert.equal((await read(a))[0].unlocked,false,'single yes stays private');
    for(const actor of [a,b]){
      for(const value of ['PrivateSurname','person@example.com','profile.invalid','555-0100']){
        assert.equal((await read(actor))[0].explanation.includes(value),false,'one yes still redacts the saved reason');
        assert.equal(JSON.stringify((await inbox(actor)).find(t=>t.id===m.id)).includes(value),false);
      }
    }
    // The score fallback is also untrusted prose when intro_text is absent.
    await db.query('update matches set intro_text=null where id=$1',[m.id]);
    await db.query('update match_scores set reason=$2 where dream_version_id=$1',[m.d.version,privateReason]);
    for(const actor of [a,b])for(const value of ['PrivateSurname','person@example.com','profile.invalid','555-0100'])
      assert.equal((await read(actor))[0].explanation.includes(value),false,'fallback score reason is redacted');
    await db.query('update matches set intro_text=$2 where id=$1',[m.id,privateReason]);
    assert.equal((await read(b))[0].accepted,false,'yes must affect caller only');
    assert.equal(await capacity(m.g.id),0);
    // Both promises are submitted together. PGlite serializes execution on its
    // single local connection; this is not a multi-session PostgreSQL race test.
    await Promise.all([respond(a,m.id,true),respond(b,m.id,true)]);
    for(const actor of [a,b]){
      const row=(await read(actor))[0];
      assert.equal(row.name,'First PrivateSurname');
      assert.equal(row.unlocked,true);
      assert.deepEqual(await directMatch(actor),[{intro_text:privateReason}],'unlocked participant can access the authorized full reason');
      assert.equal(row.explanation,privateReason,'authorized full reason survives unlock');
      assert.equal(row.email,`${actor===a?b:a}@synthetic.invalid`);
      assert.equal(row.theirs,actor===a?m.g.text:m.d.text);
      assert.deepEqual(row.links,{linkedin:'https://linkedin.com/in/shared',website:'https://shared.invalid'});
      assert.equal(row.host,'Test Host');
      assert.equal((await inbox(actor)).find(t=>t.id===m.id)?.name,'First PrivateSurname');
      assert.equal(((await inbox(actor)).find(t=>t.id===m.id) as unknown as {reason:string}).reason,privateReason);
    }
    const unlocked=(await db.query<{unlocked_at:string;capacity_counted_at:string}>('select unlocked_at,capacity_counted_at from matches where id=$1',[m.id])).rows[0];
    assert.ok(unlocked.unlocked_at&&unlocked.capacity_counted_at);
    await Promise.all([respond(a,m.id,true),respond(b,m.id,true)]);
    assert.equal(await capacity(m.g.id),1,'duplicate yes consumes capacity once');
    assert.deepEqual((await db.query('select unlocked_at,capacity_counted_at from matches where id=$1',[m.id])).rows[0],unlocked);
    const replacement=(await db.query<{id:string}>(`insert into entry_versions(entry_id,raw_text,accepted_text,slots,template_id,content_hash)
      select entry_id,'Edited text','Edited replacement should never appear',slots,template_id,'cp-b-edit' from entry_versions where id=$1 returning id`,[m.d.version])).rows[0].id;
    await db.query('update entries set current_version_id=$1 where id=$2',[replacement,m.d.id]);
    assert.equal((await read(a))[0].mine,m.d.text,'later edits must not replace the matched version');
    const passed=await makeMatch(a,c,2);
    await respond(a,passed.id,true);
    await respond(c,passed.id,false);
    await Promise.all([respond(a,passed.id,true),respond(c,passed.id,true),respond(c,passed.id,false)]);
    assert.equal((await read(a)).some(r=>r.id===passed.id),false,'hide from other person');
    assert.equal((await inbox(a)).some(t=>t.id===passed.id),false,'alternate inbox hides counterpart pass');
    const decliner=(await read(c)).find(r=>r.id===passed.id)!;
    assert.equal(decliner.declined,true);
    assert.equal(decliner.unlocked,false);
    assert.equal(decliner.email,null);
    assert.equal(decliner.theirs,'');
    const passedThread=(await inbox(c)).find(t=>t.id===passed.id)!;
    assert.equal(passedThread.name,'First');
    assert.equal(passedThread.declined,true);
    assert.equal(passedThread.status,'You passed');
    assert.deepEqual(passedThread.messages,[]);
    assert.equal(await capacity(passed.g.id),0,'decline after yes never consumes capacity');
    await respond(a,passed.id,false);
    assert.equal((await read(a)).find(r=>r.id===passed.id)?.declined,true,'each caller can record their own pass');
    await respond(b,m.id,false);
    await respond(b,m.id,true);
    assert.equal((await read(a)).some(r=>r.id===m.id),false);
    assert.equal((await read(b))[0].unlocked,false,'a decline cannot be reversed');
    assert.equal(await capacity(m.g.id),1,'previously used capacity is not counted again');
    // Two pending matches can target one remaining place. Only one may unlock.
    const limited=f.rows.find(r=>r.person===c&&r.side==='give'&&r.position===3)!;
    const limitedVersion=(await db.query<{id:string}>(`insert into entry_versions(entry_id,raw_text,accepted_text,slots,template_id,content_hash)
      select entry_id,raw_text,accepted_text,slots,template_id,'cp-b-limited' from entry_versions where id=$1 returning id`,[limited.version])).rows[0].id;
    await db.query(`insert into entry_labels select (jsonb_populate_record(null::entry_labels,
      to_jsonb(l)||jsonb_build_object('entry_version_id',$1::uuid,'capacity_n',1))).*
      from entry_labels l where entry_version_id=$2`,[limitedVersion,limited.version]);
    await db.query('update entries set current_version_id=$1 where id=$2',[limitedVersion,limited.id]);
    limited.version=limitedVersion;
    const firstPlace=await makeMatch(host,c,3),secondPlace=await makeMatch(outsider,c,3);
    await respond(host,firstPlace.id,true);
    await respond(c,firstPlace.id,true);
    await respond(outsider,secondPlace.id,true);
    await assert.rejects(respond(c,secondPlace.id,true),/Contribution capacity reached/);
    assert.equal(await capacity(limited.id),1);
    const exhausted=(await db.query<{unlocked_at:string|null;accepted_by_a_at:string|null;accepted_by_b_at:string|null;person_a:string}>('select * from matches where id=$1',[secondPlace.id])).rows[0];
    assert.equal(exhausted.unlocked_at,null);
    assert.equal(exhausted.person_a===c?exhausted.accepted_by_a_at:exhausted.accepted_by_b_at,null,'failed unlock rolls back that yes');
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select attendee_intro_matches($1)',[a]),/permission denied/);
    await db.exec('reset role');
    await db.exec('set role service_role');
    await assert.rejects(db.query("select dream_private.communicate($1,'inbox')",[a]),/permission denied/);
    assert.ok((await db.query<{data:unknown}>("select communicate($1,'inbox') data",[c])).rows[0].data,'authorized public wrapper remains callable');
    await db.exec('reset role');
    assert.throws(()=>introResponseSchema.parse({id:m.id,actor:outsider}));
    assert.throws(()=>introResponseSchema.parse({id:'bad-id'}));
    const http=await readFile(new URL('../http.ts',import.meta.url),'utf8');
    assert.match(http,/const actor=await ensurePerson\(user\)/);
    assert.match(http,/case 'accept-intro':case 'decline-intro'/);
    assert.match(http,/respondToIntro\(actor,body.payload,body.action==='accept-intro'\)/);
    assert.match(http,/claimIntro\(p.scope,String\(data\)\)/);
    const page=await readFile(new URL('../../../artifacts/dream/src/pages/Matches.tsx',import.meta.url),'utf8');
    for(const copy of ['Yes, introduce us','Not now','You passed','Introduced','Say hello'])assert.ok(page.includes(copy));
  }finally{
    await db.exec('reset role');
    await db.close();
  }
});
