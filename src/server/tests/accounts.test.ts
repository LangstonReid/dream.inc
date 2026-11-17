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
    const first=await createFixture(sql,2),second=await createFixture(sql,2);
    await sql.exec('insert into auth.users(id,email) select id,email from people;update people set auth_user_id=id');
    const [host,member]=first.people,[otherHost]=second.people;
    const event={id:'account-session-event',name:'Session test community',token:'session-test-community',active:true};
    await sql.query('select capture_save_event($1,$2::jsonb)',[host,JSON.stringify(event)]);
    const savedEvent=(await sql.query<{id:string}>('select id from events where legacy_id=$1',[event.id])).rows[0].id;
    const eventScope=(await sql.query<{id:string}>('select id from scopes where event_id=$1',[savedEvent])).rows[0].id;
    await sql.query('insert into scope_memberships(scope_id,person_id,role) values($1,$2,\'attendee\')',[eventScope,member]);

    const identities=new Map([
      ['host-session',host],['member-session',member],['other-session',otherHost],
      ['unconfirmed-session',member],
    ]);
    const allowedRPCs:Record<string,string[]>={
      ensure_person:['p_auth','p_email','p_first','p_last'],
      capture_snapshot:['p_actor'],capture_settings:['p_actor','p_profile'],
      capture_save_event:['p_actor','p_event'],dream_invite:['invite_key'],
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
      const response={setHeader:()=>undefined,status:(code:number)=>{status=code;return response;},json:(value:unknown)=>{body=value;}};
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
    // A signed-in client cannot directly invoke server-only actor RPCs.
    await sql.exec('set role authenticated');
    await assert.rejects(sql.query('select capture_snapshot($1)',[host]),/permission denied/i);
  }finally{t.mock.restoreAll();await sql.exec('reset role');await sql.close();}
});
