import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
import {handleCapture} from '../http.js';

test('independent authenticated API sessions persist profiles and enforce owner and admin boundaries',async(t)=>{
  // Only the Supabase HTTP transport is replaced. Real migrations, functions,
  // ownership checks and durable application state run in isolated PostgreSQL.
  process.env.SUPABASE_URL='https://isolated-accounts.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY='synthetic-service-only';
  process.env.DREAM_RELATIONAL_BACKEND='1';
  process.env.AI_PROVIDER='stub';
  const sql=await testDatabase();
  try{
    const first=await createFixture(sql,3),second=await createFixture(sql,2);
    await sql.exec('insert into auth.users(id,email) select id,email from people;update people set auth_user_id=id');
    const [host,member,repeatMember]=first.people,[otherHost]=second.people;
    const event={id:'account-session-event',name:'Session test community',token:'session-test-community',active:true};
    await sql.query('select capture_save_event($1,$2::jsonb)',[host,JSON.stringify(event)]);
    const savedEvent=(await sql.query<{id:string}>('select id from events where legacy_id=$1',[event.id])).rows[0].id;
    const eventScope=(await sql.query<{id:string}>('select id from scopes where event_id=$1',[savedEvent])).rows[0].id;
    await sql.query('insert into scope_memberships(scope_id,person_id,role) values($1,$2,\'attendee\')',[eventScope,member]);

    const identities=new Map([
      ['host-session',host],['member-session',member],['other-session',otherHost],
      ['repeat-member-session',repeatMember],
      ['unconfirmed-session',member],
    ]);
    const allowedRPCs:Record<string,string[]>={
      ensure_person:['p_auth','p_email','p_first','p_last'],
      capture_snapshot:['p_actor'],capture_settings:['p_actor','p_profile'],
      capture_save_event:['p_actor','p_event'],dream_invite:['invite_key'],
      respond_to_match:['p_actor','p_match','p_accept'],
    };
    t.mock.method(globalThis,'fetch',async(input:Parameters<typeof fetch>[0],init?:RequestInit)=>{
      const request=new Request(input,init);
      const url=new URL(request.url);
      assert.equal(url.hostname,'isolated-accounts.invalid','Tests must never call hosted services');
      if(url.pathname==='/auth/v1/user'){
        const token=request.headers.get('authorization')?.replace(/^Bearer /i,'')??'';
        const id=identities.get(token);
        return Response.json(id?{
          id,email:`${id}@synthetic.invalid`,user_metadata:{},app_metadata:{},
          email_confirmed_at:token==='unconfirmed-session'?null:'2026-11-15T00:00:00Z',
        }:{message:'Invalid token'}, {status:id?200:401});
      }
      const name=url.pathname.replace('/rest/v1/rpc/','');
      const keys=allowedRPCs[name];
      assert.ok(keys,`Unexpected database call: ${url.pathname}`);
      const args=await request.json() as Record<string,unknown>;
      try{
        const values=keys.map(key=>typeof args[key]==='object'?JSON.stringify(args[key]):args[key]);
        const result=await sql.query<{data:unknown}>(`select ${name}(${keys.map((_,i)=>`$${i+1}`).join(',')}) data`,values);
        return Response.json(result.rows[0].data??null);
      }catch(error){
        return Response.json({message:error instanceof Error?error.message:'Database rejected request'},{status:403});
      }
    });
    const call=async(token:string,action:string,payload?:unknown)=>{
      let status=200,body:any;
      const response={setHeader:()=>undefined,status:(code:number)=>{status=code;return response;},json:(value:unknown)=>{body=JSON.parse(JSON.stringify(value));}};
      await handleCapture({method:'POST',headers:{authorization:token?`Bearer ${token}`:undefined},body:{action,payload}},response);
      return {status,body};
    };
    assert.equal((await call('','load')).status,401);
    assert.equal((await call('invalid-session','load')).status,401);
    assert.equal((await call('unconfirmed-session','load')).status,401);
    const profile={firstName:'Fictional',lastName:'Member',notify:{newMatch:false,newMessage:false},activeEventId:event.id};
    assert.equal((await call('member-session','profile',profile)).status,200);
    // Fresh authenticated reads, not a shared browser store or mutation result.
    const reloaded=await call('member-session','load');
    assert.equal(reloaded.status,200);
    assert.equal(reloaded.body.data.profile.firstName,'Fictional');
    assert.equal(reloaded.body.data.profile.notify.newMatch,false);
    assert.ok(reloaded.body.data.events.some((e:any)=>e.id===event.id));
    const separate=await call('other-session','load');
    assert.ok(!separate.body.data.events.some((e:any)=>e.id===event.id));
    assert.notEqual(separate.body.data.profile.firstName,'Fictional');
    assert.equal((await call('host-session','event',{...event,name:'Persisted event title'})).status,200);
    assert.equal((await call('member-session','load')).body.data.events.find((e:any)=>e.id===event.id).data.name,'Persisted event title');
    assert.equal((await call('other-session','event',{...event,name:'Stolen event'})).status,403);
    assert.equal((await call('member-session','event',{...event,name:'Member takeover'})).status,403);
    assert.equal((await call('member-session','profile',{...profile,userId:host})).status,400);
    for(const session of ['host-session','member-session','other-session']){
      assert.equal((await call(session,'admin')).status,403);
    }
    const publicInvite=await call('','invite',event.token);
    assert.equal(publicInvite.status,200);
    assert.equal(publicInvite.body.data.name,'Persisted event title');
    assert.equal(publicInvite.body.data.members,undefined);
    const dream=first.rows.find(r=>r.person===host&&r.side==='dream')!;
    const give=first.rows.find(r=>r.person===member&&r.side==='give')!;
    const introduction=(await sql.query<{id:string}>(`insert into matches(scope_id,person_a,person_b,
      matched_dream_version_id,matched_give_version_id,accepted_by_organizer_id)
      values($1,least($2::uuid,$3::uuid),greatest($2::uuid,$3::uuid),$4,$5,$2) returning id`,
      [first.scope,host,member,dream.version,give.version])).rows[0].id;
    assert.equal((await call('','accept-intro',{id:introduction})).status,401);
    assert.equal((await call('other-session','accept-intro',{id:introduction})).status,403);
    assert.equal((await call('other-session','decline-intro',{id:introduction})).status,403);
    assert.equal((await call('host-session','accept-intro',{id:introduction,actor:member})).status,400);
    assert.equal((await call('host-session','decline-intro',{id:'invalid'})).status,400);
    assert.deepEqual(await call('host-session','accept-intro',{id:introduction}),{status:200,body:{data:null}},
      'A saved consent must survive JSON serialization as a success envelope');
    const consent=(await sql.query<{person_a:string;accepted_by_a_at:string|null;accepted_by_b_at:string|null;unlocked_at:string|null}>(
      'select * from matches where id=$1',[introduction])).rows[0];
    assert.ok(consent.person_a===host?consent.accepted_by_a_at:consent.accepted_by_b_at);
    assert.equal(consent.person_a===member?consent.accepted_by_a_at:consent.accepted_by_b_at,null,'authenticated token chooses only its own side');
    assert.equal(consent.unlocked_at,null);
    assert.equal((await call('member-session','decline-intro',{id:introduction})).status,200);
    assert.equal((await call('member-session','accept-intro',{id:introduction})).status,200);
    assert.equal((await sql.query<{unlocked_at:string|null}>('select unlocked_at from matches where id=$1',[introduction])).rows[0].unlocked_at,null);
    // Exercise the real authenticated HTTP action on an unlocked match, not
    // just its database function. Transport stays inside this isolated DB.
    const repeatGive=first.rows.find(r=>r.person===repeatMember&&r.side==='give')!;
    const repeatId=(await sql.query<{id:string}>(`insert into matches(scope_id,person_a,person_b,
      matched_dream_version_id,matched_give_version_id,accepted_by_organizer_id,intro_text)
      values($1,least($2::uuid,$3::uuid),greatest($2::uuid,$3::uuid),$4,$5,$2,'A saved introduction.')
      returning id`,[first.scope,host,repeatMember,dream.version,repeatGive.version])).rows[0].id;
    assert.equal((await call('host-session','accept-intro',{id:repeatId})).status,200);
    const accepted=await call('repeat-member-session','accept-intro',{id:repeatId});
    assert.deepEqual(accepted,{status:200,body:{data:null}});
    await sql.query('select discover_introduction_notifications()');
    const repeatState=async()=>({
      match:(await sql.query<{unlocked_at:string|null;[key:string]:unknown}>('select * from matches where id=$1',[repeatId])).rows[0],
      capacity:(await sql.query('select capacity_used from entries where id=$1',[repeatGive.id])).rows[0],
      notifications:(await sql.query('select * from notification_outbox where match_id=$1 order by id',[repeatId])).rows,
      logs:(await sql.query('select * from message_log where match_id=$1 order by id',[repeatId])).rows,
      jobs:(await sql.query('select * from scoring_jobs where scope_id=$1 order by id',[first.scope])).rows,
    });
    const beforeRepeat=await repeatState();
    assert.ok(beforeRepeat.match.unlocked_at);
    assert.deepEqual(beforeRepeat.capacity,{capacity_used:1});
    assert.equal(beforeRepeat.notifications.filter((n:any)=>n.kind==='introduced').length,2);
    for(const session of ['host-session','repeat-member-session']){
      const repeated=await call(session,'accept-intro',{id:repeatId});
      assert.deepEqual(repeated,accepted,'repeat HTTP accept returns the same response');
      await sql.query('select discover_introduction_notifications()');
      assert.deepEqual(await repeatState(),beforeRepeat,'no changed state, extra email, job or capacity');
    }
    // A signed-in client cannot directly invoke server-only actor RPCs.
    await sql.exec('set role authenticated');
    await assert.rejects(sql.query('select capture_snapshot($1)',[host]),/permission denied/i);
  }finally{t.mock.restoreAll();await sql.exec('reset role');await sql.close();}
});
