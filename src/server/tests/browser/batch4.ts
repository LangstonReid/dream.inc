// Run with: pnpm --filter @workspace/dream-backend exec tsx tests/browser/batch4.ts
// --before asserts the old bug and captures the untouched UI. Default is the regression.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium, type Browser} from 'playwright';
import {testDatabase} from '../../data/test-database.js';
import {createFixture} from '../../data/synthetic-fixtures.js';
import {handleCapture} from '../../http.js';
import {getOrganizerMatches} from '../../data/matching.js';

const before=process.argv.includes('--before');
const batch6=process.argv.find(arg=>arg.startsWith('--batch6='))?.split('=')[1];
const phase=batch6??(before?'before':'after');
const output=resolve(import.meta.dirname,`../../../../generated-artifacts/batch-${batch6?'6':'4'}`);
const origin='http://127.0.0.1:5491';
const dbOrigin='https://isolated-batch4.invalid';
const key='sb_publishable_browser_fixture_only';
Object.assign(process.env,{SUPABASE_URL:dbOrigin,SUPABASE_SERVICE_ROLE_KEY:'fixture-service-only',DREAM_RELATIONAL_BACKEND:'1',AI_PROVIDER:'stub',
  NOTIFICATION_FROM:'',DREAM_NOTIFICATION_FROM:''});
const rpcParams:Record<string,string[]>={
  ensure_person:['p_auth','p_email','p_first','p_last'],
  capture_snapshot:['p_actor'],attendee_intro_matches:['p_actor'],respond_to_match:['p_actor','p_match','p_accept'],
  live_conversation:['p_actor','p_action','p_payload'],communicate:['p_actor','p_action','p_payload'],
  organizer_match_cards:['p_actor','p_scope','p_band'],
};
const db=await testDatabase();
const nativeFetch=globalThis.fetch;
let browser:Browser|undefined;
let vite:ReturnType<typeof spawn>|undefined;
let server:ReturnType<typeof createServer>|undefined;
try {
  await mkdir(output,{recursive:true});
  const fixture=await createFixture(db,3),[host,ada,ben]=fixture.people;
  const people=[
    {id:ada,firstName:'Ada',lastName:'Park',email:'ada@fixture.invalid',token:'ada-browser'},
    {id:ben,firstName:'Ben',lastName:'Rivera',email:'ben@fixture.invalid',token:'ben-browser'},
  ];
  const title='Neighborhood Supper';
  const event={id:'batch4-browser',token:'batch4-browser',name:title,active:true,type:'Dinner',host:'Supper host',palette:'amber',mark:'NS'};
  const eid=(await db.query<{id:string}>('select capture_save_event($1,$2) id',[host,JSON.stringify(event)])).rows[0].id;
  const scope=(await db.query<{id:string}>('select id from scopes where event_id=$1',[eid])).rows[0].id;
  for(const p of people){
    await db.query('insert into auth.users(id,email) values($1,$2)',[p.id,p.email]);
    await db.query('update people set auth_user_id=id,email=$2,first_name=$3,last_name=$4,display_name=$3||\' \'||$4 where id=$1',[p.id,p.email,p.firstName,p.lastName]);
    await db.query("insert into scope_memberships(scope_id,person_id,role,onboarding_completed_at,profile_settings) values($1,$2,'attendee',now(),'{\"mode\":\"typed\",\"profile\":{}}')",[scope,p.id]);
    await db.query('update entries set scope_id=$1 where person_id=$2 and scope_id=$3',[scope,p.id,fixture.scope]);
  }
  const dream=fixture.rows.find(r=>r.person===ada&&r.side==='dream')!,give=fixture.rows.find(r=>r.person===ben&&r.side==='give')!;
  const addVersion=async(entry:string,text:string)=>(await db.query<{id:string}>(`insert into entry_versions(entry_id,raw_text,accepted_text,slots,template_id,content_hash)
    values($1,$2,$2,'{}','legacy',encode(extensions.digest($2::text,'sha256'),'hex')) returning id`,[entry,text])).rows[0].id;
  const dreamVersion=await addVersion(String(dream.id),'Find a weekday morning running partner.');
  const giveVersion=await addVersion(String(give.id),'Show a neighbor my favorite morning running route.');
  const reason='Ben knows the neighborhood running routes Ada wants to explore.';
  const match=(await db.query<{id:string}>(`insert into matches(scope_id,person_a,person_b,
    matched_dream_version_id,matched_give_version_id,accepted_by_organizer_id,intro_text)
    values($1,least($2::uuid,$3::uuid),greatest($2::uuid,$3::uuid),$4,$5,$6,$7) returning id`,
  [scope,ada,ben,dreamVersion,giveVersion,host,reason])).rows[0].id;
  const state=async()=>(await db.query<{yes:number;unlocked:boolean;capacity:number;threads:number;sent:number}>(`select
      (case when accepted_by_a_at is null then 0 else 1 end + case when accepted_by_b_at is null then 0 else 1 end) yes,
      unlocked_at is not null unlocked,(select capacity_used from entries where id=$2) capacity,
      (select count(*)::int from conversations where match_id=$1) threads,
      (select count(*)::int from notification_log) sent from matches where id=$1`,[match,give.id])).rows[0];
  const auth=(token:string|undefined)=>{
    const p=people.find(p=>p.token===token);
    const created='2026-11-22T00:00:00Z';
    return p?Response.json({id:p.id,email:p.email,created_at:created,email_confirmed_at:created,role:'authenticated',aud:'authenticated',
      app_metadata:{},user_metadata:{firstName:p.firstName,lastName:p.lastName}}):Response.json({message:'Test session required'},{status:401});
  };
  let failedReads=0,failNextWrite=false,failReadsAfterWrite=false;
  globalThis.fetch=async(input,init)=>{
    const request=new Request(input,init);
    const url=new URL(request.url);
    assert.equal(url.origin,dbOrigin,'The test must not contact any hosted service');
    if(url.pathname==='/auth/v1/user')return auth(request.headers.get('authorization')?.replace(/^Bearer /i,''));
    if(url.pathname==='/rest/v1/conversations'){
      return Response.json((await db.query(`select id,match_id,jsonb_build_array(jsonb_build_object('count',
        (select count(*) from conversation_messages cm where cm.conversation_id=c.id))) conversation_messages
        from conversations c where match_id=$1`,[match])).rows);
    }
    if(url.pathname==='/rest/v1/matches')return Response.json((await db.query('select id,scope_id,person_a,person_b from matches where id=$1',[match])).rows);
    if(url.pathname==='/rest/v1/pair_scores')return Response.json((await db.query('select scope_id,person_a,person_b from pair_scores where scope_id=$1 and reciprocal',[scope])).rows);
    if(url.pathname==='/rest/v1/scope_memberships'){
      const keys=['scope_id','person_id'].map(key=>url.searchParams.get(key)?.slice(3));
      const result=(await db.query('select role from scope_memberships where scope_id=$1 and person_id=$2 and left_at is null',keys)).rows;
      return Response.json(result);
    }
    if(url.pathname==='/rest/v1/scoring_jobs'&&request.method==='HEAD'){
      const list=(name:string)=>url.searchParams.get(name)?.slice(4,-1).split(',')??null;
      const {rows}=await db.query<{n:number}>(`select count(*)::int n from scoring_jobs where scope_id=$1
        and status=any($2::text[]) and ($3::text[] is null or kind=any($3::text[]))`,
        [url.searchParams.get('scope_id')?.slice(3),list('status'),list('kind')]);
      return new Response(null,{headers:{'content-range':`*/${rows[0].n}`}});
    }
    const name=url.pathname.replace('/rest/v1/rpc/',''),params=rpcParams[name];
    if(!params)throw new Error(`Unexpected database transport: ${url.pathname}`);
    if(name==='respond_to_match'&&failNextWrite){failNextWrite=false;return Response.json({message:'Fixture write failed'},{status:500});}
    if(name==='attendee_intro_matches'&&failedReads>0){failedReads--;return Response.json({message:'Fixture read failed'},{status:500});}
    const args=await request.json() as Record<string,unknown>;
    try{
      const values=params.map(p=>typeof args[p]==='object'?JSON.stringify(args[p]):args[p]);
      const sqlCall=`${name}(${params.map((_,i)=>`$${i+1}`).join(',')})`;
      if(name==='organizer_match_cards')return Response.json((await db.query(`select * from ${sqlCall}`,values)).rows);
      const result=await db.query<{data:unknown}>(`select ${sqlCall} data`,values);
      if(name==='respond_to_match'){
        if(failReadsAfterWrite){failedReads=1;failReadsAfterWrite=false;}
        return new Response(null,{status:204});
      }
      return Response.json(result.rows[0].data??null);
    }catch(e){return Response.json({message:e instanceof Error?e.message:'Fixture SQL failed'},{status:403});}
  };
  server=createServer(async(req,res)=>{
    try{
      let body='';for await(const chunk of req)body+=chunk;
      const envelope={setHeader:(n:string,v:string)=>res.setHeader(n,v),status:(n:number)=>{res.statusCode=n;return envelope;},
        json:(value:unknown)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(value));}};
      await handleCapture({method:req.method,headers:req.headers,body:JSON.parse(body)},envelope);
    }catch(e){console.error(e);res.statusCode=500;res.end('{}');}
  });
  await new Promise<void>(ok=>server!.listen(0,'127.0.0.1',ok));
  const api=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
  const call=(token:string,action:string,payload?:unknown)=>nativeFetch(api,{method:'POST',
    headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({action,payload})});
  const viteEnv={PATH:process.env.PATH,HOME:process.env.HOME,PORT:'5491',BASE_PATH:'/',SUPABASE_URL:dbOrigin,SUPABASE_PUBLISHABLE_KEY:key};
  vite=spawn('pnpm',['--filter','@workspace/dream','exec','vite','--config','vite.config.ts','--host','127.0.0.1'],
    {cwd:resolve(import.meta.dirname,'../../../..'),env:viteEnv,detached:true,stdio:['ignore','pipe','pipe']});
  let viteLog='';vite.stdout?.on('data',x=>viteLog+=x);vite.stderr?.on('data',x=>viteLog+=x);
  for(let i=0;;i++){
    if(await nativeFetch(origin).then(r=>r.ok).catch(()=>false))break;
    if(i===100||vite.exitCode!==null)throw Error(viteLog);
    await new Promise(r=>setTimeout(r,200));
  }
  browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,args:['--no-sandbox']});
  const context=async(p:typeof people[number],viewport={width:1440,height:900})=>{
    const ctx=await browser!.newContext({viewport,reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']});
    const user=await auth(p.token).json();
    const session={access_token:p.token,refresh_token:`refresh-${p.token}`,
      token_type:'bearer',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,user};
    await ctx.addInitScript({content:`if(location.origin===${JSON.stringify(origin)})localStorage.setItem('sb-isolated-batch4-auth-token',${JSON.stringify(JSON.stringify(session))});`});
    await ctx.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin===dbOrigin&&url.pathname==='/auth/v1/user'){
        const r=await auth((await request.allHeaders()).authorization?.replace(/^Bearer /i,''));
        return route.fulfill({status:r.status,contentType:'application/json',body:await r.text(),headers:{'access-control-allow-origin':'*'}});
      }
      if(url.origin===origin&&url.pathname==='/api/capture'){
        const body=request.postDataJSON();
        if(body.action==='accept-intro')await new Promise(r=>setTimeout(r,400)); // makes the working state observable
        const r=await nativeFetch(api,{method:'POST',headers:await request.allHeaders(),body:request.postData()});
        return route.fulfill({status:r.status,contentType:'application/json',body:await r.text()});
      }
      if(url.origin===origin)return route.continue();
      return route.abort();
    });
    await ctx.routeWebSocket(/wss:\/\/isolated-batch4\.invalid\//,socket=>socket.close());
    return ctx;
  };
  if(batch6){
    assert.ok(['before','after'].includes(batch6));
    for(const p of people)assert.equal((await call(p.token,'accept-intro',{id:match})).status,200);
    const cid=(await db.query<{id:string}>('select id from conversations where match_id=$1',[match])).rows[0].id;
    for(const [p,text] of [[people[1],'Hi Ada, I would love to share a route.'],[people[0],'That sounds great! Are weekday mornings good for you?']] as const){
      assert.equal((await call(p.token,'send',{conversationId:cid,clientId:crypto.randomUUID(),text})).status,200);
    }
    for(const [size,viewport] of [['desktop',{width:1440,height:900}],['375',{width:375,height:812}]] as const){
      const ctx=await context(people[1],viewport);
      const page=await ctx.newPage();
      await page.goto(`${origin}/matches`);
      const row=page.getByTestId(`card-match-${match}`);
      await row.waitFor();
      if(batch6==='after'){
        assert.equal(await page.getByRole('region',{name:'Your matches'}).getByRole('link',{name:'Say hello',exact:true}).count(),0);
        assert.equal(await page.getByRole('region',{name:'Your matches'}).getByRole('button',{name:/Copy email address/}).count(),0);
        if(size==='desktop')await page.getByTestId('detail-match').getByText('Open conversation',{exact:true}).waitFor();
      }
      await page.screenshot({path:`${output}/matches-list-${phase}-${size}.png`,animations:'disabled'});
      if(batch6==='before'||size==='375')await row.click();
      await page.getByTestId('detail-match').waitFor();
      if(batch6==='after'){
        await page.goto(`${origin}/matches/${match}`);
        await page.getByTestId('detail-match').getByText('Open conversation',{exact:true}).waitFor();
        await page.getByTestId('detail-match').getByRole('button',{name:/Copy email address/}).waitFor();
        await page.getByTestId('detail-match').getByText("Ada's Dream",{exact:true}).waitFor();
        assert.equal(await page.getByText('Strong',{exact:true}).count(),0);
      }
      await page.screenshot({path:`${output}/matches-${phase}-${size}.png`,fullPage:size==='375',animations:'disabled'});
      await page.goto(`${origin}/messages/${cid}`);
      await page.getByText('That sounds great! Are weekday mornings good for you?',{exact:true}).waitFor();
      await page.getByTestId('button-toggle-why').click();
      if(batch6==='after'){
        await page.getByText("Ada's Dream",{exact:true}).waitFor();
        const menu=page.getByRole('button',{name:'Conversation options',exact:true});
        await menu.click();
        await page.getByRole('button',{name:'Block conversation',exact:true}).waitFor();
        await page.keyboard.press('Escape');
        await page.getByRole('button',{name:'Block conversation',exact:true}).waitFor({state:'hidden'});
        const send=page.getByRole('button',{name:'Send',exact:true});
        assert.equal(await send.isEnabled(),false);
        await page.getByRole('textbox',{name:'Message Ada Park'}).fill('A draft that will not be sent.');
        assert.ok(await send.isEnabled());
        assert.match(await send.getAttribute('class')??'',/btn-accent/);
        assert.ok(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'));
        const sendBounds=await send.boundingBox();
        assert.ok(sendBounds&&sendBounds.y>=0&&sendBounds.y+sendBounds.height<=viewport.height,
          'Send remains visible with the reason card open');
      }else await page.getByRole('textbox',{name:'Message Ada Park'}).fill('A draft that will not be sent.');
      await page.screenshot({path:`${output}/conversation-${phase}-${size}.png`,animations:'disabled'});
      await ctx.close();
    }
    assert.equal((await state()).sent,0);
    assert.equal((await db.query<{n:number}>('select count(*)::int n from notification_outbox')).rows[0].n,0);
    console.log(`Captured Batch 6 ${phase} screens at both widths. No email was queued or sent.`);
  }else{
  const a=await (await context(people[0])).newPage(),b=await (await context(people[1])).newPage();
  const signal=()=>console.log(`API and UI ${phase}: two separate attendee sessions, only local fixtures`);
  await a.goto(`${origin}/matches/${match}?event=${event.id}`);await b.goto(`${origin}/matches/${match}?event=${event.id}`);
  const yesA=a.getByTestId('button-accept-match'),yesB=b.getByTestId('button-accept-match');
  await yesB.waitFor({timeout:20000});
  if(!before){
    failNextWrite=true;
    await yesA.click();
    await a.getByText('That did not go through. Try again.',{exact:true}).last().waitFor();
    assert.equal((await state()).yes,0);
    assert.equal(await yesA.isEnabled(),true);
    failReadsAfterWrite=true;
  }
  const tap=async(page:typeof a,button:typeof yesA)=>{
    const post=page.waitForResponse(r=>r.url().endsWith('/api/capture')&&r.request().postDataJSON().action==='accept-intro');
    await button.click();
    if(!before){
      await button.getByText('Saving…',{exact:true}).waitFor({timeout:3000});
      assert.equal(await button.isEnabled(),false);
    }
    const res=await post;assert.equal(res.status(),200);return res.json();
  };
  const first=await tap(a,yesA);
  assert.equal((await state()).yes,1);
  assert.equal((await state()).unlocked,false);
  if(before){
    assert.deepEqual(first,{},'Actual wire response omitted its data property');
    await a.getByText('Could not save your response',{exact:true}).waitFor();
    assert.equal(await yesA.textContent(),'Yes, introduce us');
    await a.reload();await a.getByTestId('button-accept-match').getByText('Waiting for your yes').waitFor();
  }else{
    assert.ok(Object.hasOwn(first,'data'));
    await a.getByText('You said yes. Waiting on Ben.',{exact:true}).last().waitFor();
    assert.equal(await yesA.count(),0);
    assert.equal(await a.getByText('ben@fixture.invalid',{exact:true}).count(),0);
  }
  const second=await tap(b,yesB);
  const committed=await state();assert.deepEqual(committed,{yes:2,unlocked:true,capacity:1,threads:1,sent:0});
  if(before){
    assert.deepEqual(second,{});
    await b.getByText('Could not save your response',{exact:true}).waitFor();
    await b.reload();
  }else{
    assert.ok(Object.hasOwn(second,'data'));
    await b.getByText('ada@fixture.invalid',{exact:true}).last().waitFor();
    assert.equal(await a.getByText('That did not go through. Try again.',{exact:true}).count(),0);
    assert.equal(await b.getByText('That did not go through. Try again.',{exact:true}).count(),0);
    const repeat=await call(people[1].token,'accept-intro',{id:match});
    assert.equal(repeat.status,200);assert.deepEqual(await repeat.json(),{data:null});
    assert.deepEqual(await state(),committed);
    // The unlock already queued reconciliation. An intro lease can reuse that
    // scope-wide job. Neither counts as a waiting scoring batch.
    await db.query("select enqueue_scoring('recompute_pairs',null,$1,'intro lease retry',600)",[scope]);
    assert.equal((await getOrganizerMatches(host,scope,50)).pending,0);
    // Fixture initialization queued work under its original organization scope.
    await db.query("update scoring_jobs set status='done' where entry_id=$1",[dream.id]);
    await db.query("select enqueue_scoring('score_entry',$1,$2,'fixture scoring')",[dream.id,scope]);
    assert.equal((await getOrganizerMatches(host,scope,50)).pending,1);
  }
  await b.getByTestId('text-explanation').getByText(reason,{exact:true}).waitFor();
  const cid=(await db.query<{id:string}>('select id from conversations where match_id=$1',[match])).rows[0].id;
  if(!before){
    const route=`${origin}/messages/${cid}`;
    await b.goto(route);
    await b.getByRole('link',{name:'Matches',exact:true}).last().waitFor();
    const composer=b.getByRole('textbox',{name:'Message Ada Park'});
    await b.getByText('A first message to get you started. Edit it or write your own.').waitFor();
    assert.match(await composer.inputValue(),/^Hi Ada/);
    await b.getByText("Ada's Dream",{exact:true}).waitFor();
    await b.getByText('Your Give',{exact:true}).waitFor();
    assert.equal(await b.getByTestId('button-toggle-why').count(),0);
    await b.getByRole('button',{name:/Copy email/}).click();
    await b.getByText('Copied',{exact:true}).waitFor();
    await composer.fill('Hi Ada, I would love to share a route.');
    await composer.press('Shift+Enter');assert.match(await composer.inputValue(),/\n/);
    await composer.press('Enter');
    await b.getByRole('log',{name:'Conversation with Ada Park'}).getByText('Hi Ada, I would love to share a route.',{exact:true}).waitFor();
    await b.locator('[data-testid="button-toggle-why"][aria-expanded="false"]').waitFor();
    assert.equal(await composer.inputValue(),'');
    const alerts=b.getByRole('switch',{name:'Email me when Ada replies'});
    const label=b.getByText('Email me when Ada replies',{exact:true});
    await label.click();await b.getByText('Email alerts on.',{exact:true}).waitFor();
    await b.reload();await alerts.waitFor();assert.equal(await alerts.isChecked(),true);
    await label.click();await b.getByText('Email alerts off.',{exact:true}).waitFor();
  }else{
    const sent=await call(people[1].token,'send',{conversationId:cid,clientId:crypto.randomUUID(),text:'Hi Ada, I would love to share a route.'});
    assert.equal(sent.status,200);
  }
  const sent=await call(people[0].token,'send',{conversationId:cid,clientId:crypto.randomUUID(),text:'That sounds great! Are weekday mornings good for you?'});
  assert.equal(sent.status,200);
  // Capture the same viewing account and same two messages at both widths.
  for(const [size,viewport] of [['desktop',{width:1440,height:900}],['375',{width:375,height:812}]] as const){
    const ctx=await context(people[1],viewport);
    const page=await ctx.newPage();
    await page.goto(`${origin}/messages/${cid}`);
    await page.getByText('That sounds great! Are weekday mornings good for you?',{exact:true}).last().waitFor();
    if(!before){
      if(size==='desktop')await page.getByTestId('button-toggle-why').click();
      const send=await page.getByRole('button',{name:'Send',exact:true}).boundingBox();
      assert.ok(send&&send.x>=0&&send.y>=0&&send.x+send.width<=viewport.width&&send.y+send.height<=viewport.height);
      assert.ok(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'));
    }
    await page.waitForTimeout(300);
    await page.screenshot({path:`${output}/conversation-${phase}-${size}.png`});
    await ctx.close();
  }
  assert.equal((await state()).sent,0);
  assert.equal((await db.query<{n:number}>('select count(*)::int n from notification_outbox')).rows[0].n,0);
  signal();
  }
} finally {
  await browser?.close();
  server?.close();
  if(vite?.pid)try{process.kill(-vite.pid,'SIGTERM');}catch{}
  globalThis.fetch=nativeFetch;
  await db.close();
}
