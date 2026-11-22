// Deterministic end-to-end regression: real Dream frontend, HTTP handler and
// PostgreSQL migrations; isolated provider + email transport. Never send mail.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer, type ServerResponse} from 'node:http';
import {mkdir,readFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {chromium,type Browser,type BrowserContext,type Route} from 'playwright';
import {testDatabase} from '../../data/test-database.js';
import {createFixture} from '../../data/synthetic-fixtures.js';
import {attendeeEmailLinks,createEmailLinkHandler,emailLinkDigest} from '../../email-sign-in.js';
import type {NotificationMail} from '../../notifications.js';

const root=resolve(import.meta.dirname,'../../../..');
const publicDir=resolve(root,'artifacts/dream/dist/public');
const screenshots=resolve(root,'generated-artifacts/batch-7');
const sql=await testDatabase();
const [host,ada,ben,dora]=(await createFixture(sql,4)).people;
const scope=(await sql.query<{id:string}>('select id from scopes')).rows[0].id;
const eventId='email-sign-in-test';
const names=new Map<string,string>([[host,'Supper Host'],[ada,'Ada'],[ben,'Ben'],[dora,'Dora']]);
const safeAddresses=new Map<string,string>([...names].map(([id,name])=>[id,`${name.toLowerCase().replaceAll(' ','-')}@isolated.invalid`]));
const ts=new Date().toISOString();
const passport=(id:string)=>({id,aud:'authenticated',role:'authenticated',email:safeAddresses.get(id),email_confirmed_at:ts,
  created_at:ts,app_metadata:{},user_metadata:{firstName:names.get(id),lastName:'Test'}});
for(const [id,email] of safeAddresses){
  await sql.query('insert into auth.users(id,email,email_confirmed_at,encrypted_password) values($1,$2,now(),$3)',[id,email,'initial']);
  await sql.query('update people set auth_user_id=id,email=$2,first_name=$3 where id=$1',[id,email,names.get(id)]);
  await sql.query('update scope_memberships set onboarding_completed_at=now() where person_id=$1',[id]);
}
const versions=(await sql.query<{dream:string;give:string}>(`select
  (select current_version_id from entries where person_id=$1 and side='dream' limit 1) dream,
  (select current_version_id from entries where person_id=$2 and side='give' limit 1) give`,[ada,ben])).rows[0];
const match=(await sql.query<{id:string}>(`insert into matches(scope_id,person_a,person_b,
    matched_dream_version_id,matched_give_version_id,accepted_by_organizer_id,intro_text,accepted_by_a_at,accepted_by_b_at,unlocked_at)
  values($1,least($2::uuid,$3::uuid),greatest($2::uuid,$3::uuid),$4,$5,$6,'Ada wants a running partner, and Ben leads neighborhood runs.',now(),now(),now())
  returning id`,[scope,ada,ben,versions.dream,versions.give,host])).rows[0].id;
const conversation=(await sql.query<{id:string}>(`insert into conversations(match_id,scope_id,person_a,person_b)
  select id,scope_id,person_a,person_b from matches where id=$1 on conflict(match_id) do update set match_id=excluded.match_id returning id`,[match])).rows[0].id;

const rpcNames:Record<string, string[]>={
  issue_attendee_email_link:['p_id','p_digest','p_source','p_person','p_scope','p_destination','p_to'],
  access_attendee_email_link:['p_digest','p_user','p_claim','p_switch'],
  finish_attendee_email_link:['p_id','p_claim','p_success'],
  begin_attendee_global_logout:['p_user','p_attempt'],
  finish_attendee_global_logout:['p_user','p_attempt'],
  claim_attendee_email_replacements:['p_id'],
  finish_attendee_email_replacement:['p_id','p_attempt','p_sent'],
};
const rpc=async<T>(name:string,args:Record<string,unknown>={}):Promise<T>=>{
  assert.ok(Object.hasOwn(rpcNames,name));
  const a=rpcNames[name],params=a.map(key=>args[key]);
  const placeholders=params.map((_,i)=>`$${i+1}`).join(',');
  if(name==='claim_attendee_email_replacements')return (await sql.query(`select * from ${name}(${placeholders})`,params)).rows as T;
  return (await sql.query<{value:T}>(`select ${name}(${placeholders}) value`,params)).rows[0].value;
};
const store=attendeeEmailLinks(rpc,()=> 'fake-key-only-for-the-isolated-test-never-use-in-production');
const submitted=new Map<string,NotificationMail>();
const transport=async(mail:NotificationMail,idempotencyKey:string)=>{
  assert.ok(mail.to[0].endsWith('@isolated.invalid'),'Only fixture mail can reach this capture transport');
  if(!submitted.has(idempotencyKey))submitted.set(idempotencyKey,mail);
  return 'offline-only';
};
const issued=new Map<string,string>();
const session=(id:string)=>{
  const payload=Buffer.from(JSON.stringify({sub:id,exp:Math.floor(Date.now()/1000)+3600,iat:Math.floor(Date.now()/1000),jti:randomUUID()})).toString('base64url');
  const access_token=`eyJhbGciOiJIUzI1NiJ9.${payload}.fixture`,refresh_token=randomUUID();
  issued.set(access_token,id);return {access_token,refresh_token};
};

let origin='',mints=0,attempts=0,logouts=0;
let holdMint:Promise<void>|null=null;
let duringLogout:(()=>Promise<void>)|null=null;
const handler=createEmailLinkHandler(transport,{
  enabled:()=>true,origin:()=>origin,links:store,identity:async(token)=>{
    const id=issued.get(token);
    if(!id)throw new Error('Sign in required');
    return {id};
  },
  mint:async(grant)=>{mints++;await holdMint;return session(grant.authUserId);},
  endSession:async(token,kind)=>{
    if(kind==='local'){issued.delete(token);return;}
    logouts++;
    await duringLogout?.();
    const id=issued.get(token);for(const [bearer,uid] of issued)if(uid===id)issued.delete(bearer);
  },
  replace:id=>store.replacements(transport,{from:'hello@dream.inc',matchesUrl:origin},id),
});
const json=(res:ServerResponse,code:number,body:unknown)=>{
  res.writeHead(code,{'content-type':'application/json'}).end(JSON.stringify(body));
};
const server=createServer(async(req,res)=>{
  const u=new URL(req.url??'/',origin);
  if(u.pathname==='/api/attendee-email-link'){
    const parts:Buffer[]=[];for await(const part of req)parts.push(part as Buffer);
    const response={status(n:number){res.statusCode=n;return this;},json(v:unknown){json(res,res.statusCode,v);},setHeader(n:string,v:string){res.setHeader(n,v);}};
    const body=parts.length?JSON.parse(Buffer.concat(parts).toString()):undefined;
    if(body?.action==='continue')attempts++;
    await handler({method:req.method,headers:req.headers,body},response);return;
  }
  if(u.pathname==='/api/capture'){
    const id=issued.get(req.headers.authorization?.replace(/^Bearer /,'')??'');
    const parts:Buffer[]=[];for await(const part of req)parts.push(part as Buffer);
    const {action}=JSON.parse(Buffer.concat(parts).toString());
    if(!id){json(res,401,{error:'Sign in required'});return;}
    const event={id:eventId,token:eventId,name:'Isolated supper',active:true,palette:'amber',mark:'IS',host:'Supper host',type:'Dinner'};
    json(res,200,{data:action==='load'?{events:[{id:eventId,token:eventId,active:true,data:event,owner_id:host}],
      members:[{event_id:eventId,user_id:id,first_name:names.get(id),last_name:'Test',email:safeAddresses.get(id),
        data:{eventId,completedAt:ts,mode:'typed',profile:{dreams:[],gives:[]}}}],profile:{},preferences:{}}:[]});
    return;
  }
  const path=resolve(publicDir,extname(u.pathname)?`.${u.pathname}`:'index.html');
  const mime:Record<string,string>={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png'};
  try{
    assert.ok(path.startsWith(publicDir+sep));
    res.writeHead(200,{'content-type':mime[extname(path)]??'application/octet-stream','cache-control':'no-store',
      'referrer-policy':'no-referrer'}).end(await readFile(path));
  }catch{res.writeHead(404).end();}
});
await new Promise<void>(ok=>server.listen(0,'127.0.0.1',ok));
origin=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
const issue=async(personId:string,destination:string,source=`test:${randomUUID()}`)=>
  store.issue({personId,destination,origin,scopeId:scope,to:safeAddresses.get(personId)!,source});
const mustIssue=async(personId:string,destination:string,source?:string)=>{
  const href=await issue(personId,destination,source);assert.ok(href);return href;
};
const post=async(action:Record<string,unknown>,token?:string,requestOrigin=origin)=>{
  const res=await fetch(`${origin}/api/attendee-email-link`,{method:'POST',headers:{Origin:requestOrigin,
    'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(action)});
  assert.equal(res.headers.get('cache-control'),'no-store');
  return res.json() as Promise<{status:string;firstName?:string;destination?:string;maskedEmail?:string;session?:ReturnType<typeof session>}>;
};
const raw=(href:string)=>new URL(href).hash.slice(1);
const press=(href:string,token?:string,switchAccount=false)=>post({action:'continue',token:raw(href),switchAccount},token);
const inspect=(href:string,token?:string)=>post({action:'inspect',token:raw(href)},token);
const expiry=async(href:string)=>sql.query("update dream_private.attendee_email_links set expires_at=now()-interval '1 second' where digest=$1",[emailLinkDigest(raw(href))]);
const authBrowser=async(ctx:BrowserContext)=>{
  // A hard network fence: browser requests only reach the local app or an
  // intercepted provider user lookup. No provider verify or email network.
  await ctx.route('**/*',async(route:Route)=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===origin)return route.continue();
    if(url.pathname==='/auth/v1/user'){
      const uid=issued.get((await req.headerValue('authorization'))?.replace(/^Bearer /,'')??'');
      return route.fulfill({status:uid?200:401,json:uid?passport(uid):{message:'Sign in required'},headers:{
        'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'*',
      }});
    }
    return route.abort();
  });
  await ctx.routeWebSocket('**/*',socket=>socket.close());
};
let browser:Browser|undefined;
try{
  assert.equal(await issue(host,'/profile'),null,'An organizer does not get a link');
  await sql.query('update organizations set owner_id=$1 where id=(select organization_id from scopes where id=$2)',[dora,scope]);
  assert.equal(await issue(dora,'/profile'),null,'An organizer who is also an attendee still does not get a link');
  assert.equal(await issue(dora,`/matches/${match}`),null,'A nonparticipant cannot get a match link');
  const href=await mustIssue(ada,`/matches/${match}`,'introduction:stable');
  assert.equal(await issue(ada,`/matches/${match}`,'introduction:stable'),href,'Retries reuse the same bearer without storing it');
  assert.equal(await issue(ada,`/messages/${conversation}`,'introduction:stable'),null,'A send key cannot move to another destination');
  const rows=(await sql.query<Record<string,unknown>>('select * from dream_private.attendee_email_links')).rows;
  assert.ok(!JSON.stringify(rows).includes(raw(href))&&rows[0].digest===emailLinkDigest(raw(href)));
  assert.equal((await sql.query<{hours:number}>(`select extract(epoch from expires_at-created_at)::float8/3600 hours
    from dream_private.attendee_email_links where digest=$1`,[emailLinkDigest(raw(href))])).rows[0].hours,336);
  assert.equal((await sql.query<{allowed:boolean}>(`select has_function_privilege('authenticated',
    'access_attendee_email_link(text,uuid,uuid,boolean)','execute') allowed`)).rows[0].allowed,false);
  for(let i=0;i<2;i++){
    const scanner=await fetch(href,{redirect:'manual'});
    assert.equal(scanner.status,200);assert.match(await scanner.text(),/id="root"/);
  }
  assert.equal((await fetch(`${origin}/api/attendee-email-link`)).status,405);
  assert.equal((await post({action:'continue',token:raw(href),switchAccount:false},undefined,'https://other.invalid')).status,'unavailable');
  assert.equal(mints,0);assert.equal(submitted.size,0);

  await mkdir(screenshots,{recursive:true});
  browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE??'/repl/tools/bin/chromium',args:['--no-sandbox']});
  const mobile=await browser.newContext({viewport:{width:375,height:812},deviceScaleFactor:1});
  await authBrowser(mobile);
  const page=await mobile.newPage();page.setDefaultTimeout(15_000);
  const prior=attempts;
  await page.goto(href);
  await page.getByRole('button',{name:'Continue as Ada'}).waitFor();
  await page.reload();
  await page.getByRole('button',{name:'Continue as Ada'}).waitFor();
  assert.equal(mints,0);assert.equal(attempts,prior,'A reload only inspects');
  await page.getByRole('img',{name:'dream'}).waitFor();
  assert.ok((await page.getByRole('img',{name:'dream'}).boundingBox())?.width);
  await page.screenshot({path:resolve(screenshots,'continue-as-mobile.png'),animations:'disabled'});
  await page.getByRole('button',{name:'Continue as Ada'}).click();
  await page.waitForURL(`**/matches/${match}`);
  assert.equal(mints,1);
  const unreached=await mustIssue(ada,`/messages/${conversation}`);
  await page.goto(unreached);await page.waitForURL(`**/messages/${conversation}`);
  assert.equal(mints,1,'Signed-in recipient skips the gate without spending it');
  const benLink=await mustIssue(ben,'/profile');
  await page.goto(benLink);await page.getByRole('button',{name:'Switch to Ben'}).waitFor();
  assert.equal(mints,1,'Different signed-in user is retained before choosing to switch');
  await page.getByRole('button',{name:'Switch to Ben'}).click();
  await page.waitForURL('**/profile');
  assert.equal(mints,2);
  // Visiting the same attendee's next link now skips the gate, proving the
  // session actually persisted as Ben rather than only navigating.
  await page.goto(await mustIssue(ben,`/messages/${conversation}`));
  await page.waitForURL(`**/messages/${conversation}`);
  assert.equal(mints,2);
  await mobile.close();
  console.log('PASS: scanner double GET, browser reload, 375px gate, match arrival, direct open, and wrong-account switch');

  assert.equal((await inspect(href)).status,'preview','Used link does not request email until pressed');
  const [replayA,replayB]=await Promise.all([press(href),press(href)]);
  assert.deepEqual(new Set([replayA.status,replayB.status]),new Set(['resent','limited']));
  assert.equal((replayA.maskedEmail??replayB.maskedEmail),'a•••@isolated.invalid');
  assert.equal(submitted.size,1);
  const replacement=[...submitted.values()][0].text.match(/https?:\/\/\S+#\S+/)?.[0];
  assert.ok(replacement);
  const replacementResult=await press(replacement);
  assert.equal(replacementResult.destination,`/matches/${match}`);
  const expired=await mustIssue(ben,`/messages/${conversation}`);
  await expiry(expired);
  assert.equal((await inspect(expired)).status,'preview');assert.equal(submitted.size,1);
  assert.equal((await press(expired)).status,'resent');
  assert.equal((await press(expired)).status,'limited');assert.equal(submitted.size,2);
  const another=await mustIssue(ben,'/profile');await expiry(another);
  assert.equal((await press(another)).status,'limited','Recipient cooldown also applies across distinct links');
  assert.equal(submitted.size,2);
  console.log('PASS: used and expired links, one deduplicated replacement to the original destination, recipient cooldown');

  const race=await mustIssue(ada,'/profile');
  let resume!:()=>void;
  holdMint=new Promise<void>(ok=>{resume=ok;});
  const mintCount=mints;
  const first=press(race);
  for(let i=0;i<100&&mints===mintCount;i++)await new Promise(ok=>setTimeout(ok,20));
  assert.equal(mints,mintCount+1);
  assert.equal((await press(race)).status,'busy');
  await sql.query("update auth.users set encrypted_password='reset-via-provider' where id=$1",[ada]);
  resume();holdMint=null;
  assert.equal((await first).status,'unavailable','Password change fences the session being minted');
  assert.equal((await inspect(unreached)).status,'unavailable','Password change revokes all previously issued links');
  assert.equal((await press(unreached)).status,'unavailable','Revoked link cannot send replacement');
  const fenced=await mustIssue(ada,'/profile');
  const global=session(ada);
  duringLogout=async()=>{
    assert.equal(await issue(ada,'/profile'),null,'Global sign-out fences new link issuance while revoking sessions');
    assert.equal((await press(fenced)).status,'unavailable');
  };
  assert.equal((await post({action:'sign-out-everywhere'},global.access_token)).status,'signed-out');
  assert.equal(logouts,1);assert.equal((await inspect(fenced)).status,'unavailable');
  const after=await mustIssue(ben,'/profile');
  await sql.query("update scope_memberships set role='host' where person_id=$1",[ben]);
  const unprivileged=(await press(after));
  assert.equal(unprivileged.status,'unavailable','Role changes are checked again at redemption');
  const audit=(await sql.query<{outcome:string}>(`select distinct outcome from dream_private.attendee_email_link_log`)).rows.map(r=>r.outcome);
  for(const value of ['claimed','signed_in','replacement_queued','replacement_submitted','replacement_limited','revoked','fenced','ineligible'])assert.ok(audit.includes(value),value);
  console.log('PASS: concurrent single-use claim, password and global sign-out revocation, privilege recheck, safe audit');
}finally{
  await browser?.close();
  server.close();
  await sql.close();
}
