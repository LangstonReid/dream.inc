// Real migrations, HTTP handler, image decoder and browser. Storage and auth
// exercise local fixtures only; external browser traffic is intercepted.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer,type ServerResponse} from 'node:http';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {chromium,type BrowserContext} from 'playwright';
import sharp from 'sharp';
import {testDatabase} from '../../data/test-database.js';
import {createEventBrandingHandler,decodeEventLogo,publicEventLogo} from '../../event-branding.js';
import {introductionEmail} from '../../notification-templates.js';
import {membershipConfirmationMail} from '../../membership-confirmations.js';

const root=resolve(import.meta.dirname,'../../../..'),dist=resolve(root,'artifacts/dream/dist/public');
const reports=resolve(root,'generated-artifacts/batch-7');
const sql=await testDatabase();
const [owner,guest,outside,orgHost]=[randomUUID(),randomUUID(),randomUUID(),randomUUID()];
const users=new Set([owner,guest,outside,orgHost]);
const claims=new Map<string,string>();
const encoded=(x:unknown)=>Buffer.from(JSON.stringify(x)).toString('base64url');
function credentials(id:string){
  const access_token=`${encoded({alg:'HS256'})}.${encoded({sub:id,exp:Math.floor(Date.now()/1000)+3600})}.offline`;
  claims.set(access_token,id);
  return {access_token,refresh_token:randomUUID(),user:account(id),expires_at:Math.floor(Date.now()/1000)+3600};
}
const iso=new Date().toISOString();
function account(id:string){return {id,email:`${id}@isolated.invalid`,aud:'authenticated',role:'authenticated',email_confirmed_at:iso,
  created_at:iso,app_metadata:{},user_metadata:{firstName:id===owner?'Jules':'Guest',lastName:'Tester'}};}
for(const id of users){
  await sql.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id,account(id).email]);
  await sql.query("insert into people(id,auth_user_id,email,first_name,last_name) values($1,$1,$2,$3,'Tester')",[id,account(id).email,account(id).user_metadata.firstName]);
}
const one=async<T>(query:string,params:unknown[])=>(
  await sql.query<{value:T}>(query,params)).rows[0].value;
const originalId='fixture-supper',token='fixture-supper';
const fixture={id:originalId,token,active:true,name:'Fixture Supper',host:'Jules Tester',kind:'Dinner',logoText:'FS',
  hostLine:'Come share food and meet a neighbor.',location:'Long Beach',dateLabel:'Date to be announced',
  accent:'#5b3fe3',strictness:60,attendeeLabel:'guests',giveCategories:['Skills'],dreamExamples:[],createdAt:iso};
const newCaptureEvent=(actor:string,data:unknown)=>one<string>('select capture_save_event($1,$2) value',[actor,JSON.stringify(data)]);
const mainEvent=await newCaptureEvent(owner,fixture);
const otherEvent=await newCaptureEvent(outside,{...fixture,id:'other-fixture',token:'other-fixture'});
const org=(await sql.query<{organization_id:string}>('select organization_id from events where id=$1',[mainEvent])).rows[0].organization_id;
await sql.query(`insert into scope_memberships(scope_id,person_id,role,onboarding_completed_at,profile_settings)
  select id,$1,'attendee',now(),
   '{"mode":"typed","profile":{"northStar":"","linkedin":"","links":{},"visibility":{}}}'
  from scopes where event_id=$2`,[guest,mainEvent]);
await sql.query(`insert into scope_memberships(scope_id,person_id,role)
  select id,$1,'organizer' from scopes where organization_id=$2 and kind='organization'`,[orgHost,org]);

const files=new Map<string,Buffer>();
let failUpload=false,authOrigin='',origin='';
const target=(actor:string,key:string)=>one<{eventId:string;organizationId:string;logoPath:string|null}|null>(
  'select event_branding_target($1,$2) value',[actor,key]);
const readMark=(key:string)=>one<{eventLogoPath?:string;logoText?:string;name?:string;archivedAt?:string}|null>(
  'select dream_invite($1) value',[key]);
const deps={
  enabled:()=>true,
  authenticate:async(bearer:string)=>{const id=claims.get(bearer);if(!id)throw Error();return account(id);},
  ensurePerson:async(user:{id:string})=>user.id,
  target,
  save:(actor:string,key:string,details:Record<string,unknown>|null,change:boolean,logo:string|null,expected:string|null)=>
    one<{event:Record<string,unknown>;oldLogoPath:string|null}|null>(
      'select save_event_branding($1,$2,$3,$4,$5,$6) value',[actor,key,details?JSON.stringify(details):null,change,logo,expected]),
  put:async(path:string,bytes:Buffer)=>{if(failUpload){failUpload=false;throw Error('offline retry test');} files.set(path,bytes);},
  remove:async(path:string)=>{files.delete(path);},
  logoUrl:(path:unknown)=>typeof path==='string'&&files.has(path)?`${authOrigin}/storage/v1/object/public/event-logos/${path}`:undefined,
  readMark,
};
const handler=createEventBrandingHandler(deps);
const sendJson=(res:ServerResponse,status:number,body:unknown)=>res.writeHead(status,{'content-type':'application/json'}).end(JSON.stringify(body));
async function handle(req:import('node:http').IncomingMessage,res:ServerResponse){
  const url=new URL(req.url??'/',origin);
  if(url.pathname==='/api/event-logo'){
    const info=await publicEventLogo(url.searchParams.get('invite')??'',deps);
    if(info?.url)res.writeHead(302,{Location:info.url}).end();
    else if(info?.image)res.writeHead(200,{'Content-Type':'image/png'}).end(info.image);
    else res.writeHead(404).end();
    return;
  }
  if(url.pathname==='/api/event-branding'||url.pathname==='/api/capture'){
    const parts:Buffer[]=[];for await(const part of req)parts.push(part as Buffer);
    const body=JSON.parse(Buffer.concat(parts).toString());
    if(url.pathname.endsWith('/event-branding')){
      await handler({method:req.method,headers:req.headers,body},{
        setHeader(n,v){res.setHeader(n,v);},status(n){res.statusCode=n;return this;},json(value){sendJson(res,res.statusCode,value);},
      });return;
    }
    const user=claims.get(req.headers.authorization?.replace(/^Bearer /,'')??'');
    if(body.action==='invite'){sendJson(res,200,{data:await readMark(body.payload)});return;}
    if(!user){sendJson(res,401,{error:'Sign in required'});return;}
    if(body.action==='event'){sendJson(res,200,{data:await newCaptureEvent(user,body.payload)});return;}
    if(body.action==='load'){sendJson(res,200,{data:await one('select capture_snapshot($1) value',[user])});return;}
    if(body.action==='matches'&&body.payload?.eventId){
      sendJson(res,200,{data:{scope:'fixture',completed:1,minimumMembers:20,pending:0,names:{},pairs:[],matchingPaused:false,matchesMade:0,introsAccepted:0}});return;
    }
    sendJson(res,200,{data:[]});return;
  }
  const path=resolve(dist,extname(url.pathname)?`.${url.pathname}`:'index.html');
  const mime:Record<string,string>={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.svg':'image/svg+xml'};
  assert.ok(path.startsWith(dist+sep));
  const content=await readFile(path);
  res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'}).end(content);
}
const server=createServer((req,res)=>void handle(req,res).catch(()=>{if(!res.headersSent)res.writeHead(404);res.end();}));
await new Promise<void>(ok=>server.listen(0,'127.0.0.1',ok));
origin=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
const provider=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
assert.ok(provider,'Use the same public client configuration as the web build.');
authOrigin=new URL(provider).origin;
const send=async(actor:string,key:string,logo?:Buffer|null,details?:unknown)=>{
  const response=await fetch(`${origin}/api/event-branding`,{method:'POST',headers:{
    'Content-Type':'application/json',Authorization:`Bearer ${credentials(actor).access_token}`},
    body:JSON.stringify({eventId:key,logo:logo?logo.toString('base64'):logo,details}),
  });
  const body=await response.json() as {data?:typeof fixture&{eventLogoPath?:string;eventDate?:string;dateOverride?:string};error?:string};
  return {status:response.status,...body};
};
async function browserSession(ctx:BrowserContext,user?:string){
  if(user)await ctx.addInitScript(({key,data})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(data));
  },{key:`sb-${new URL(authOrigin).hostname.split('.')[0]}-auth-token`,data:credentials(user)});
  await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin===origin)return route.continue();
    if(u.origin!==authOrigin)return route.abort();
    if(u.pathname==='/auth/v1/user'){
      const id=claims.get((await route.request().headerValue('authorization'))?.replace(/^Bearer /,'')??'');
      return route.fulfill({status:id?200:401,json:id?account(id):{message:'Sign in required'},headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*'}});
    }
    const prefix='/storage/v1/object/public/event-logos/';
    const content=u.pathname.startsWith(prefix)?files.get(u.pathname.slice(prefix.length)):undefined;
    if(!content)return route.abort();
    return route.fulfill({status:200,contentType:'image/png',body:content});
  });
  await ctx.routeWebSocket('**/*',socket=>socket.close());
}

const design=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 160 160">
<rect width="160" height="160" rx="46" fill="#653a2b"/><path d="M30 81h100a50 50 0 0 1-100 0Z" fill="#ffd6a8"/>
<path d="M47 65c12-11 20-15 32-15s20 4 34 15M70 42c0-13 9-24 23-28" stroke="#ffd6a8" stroke-width="6" stroke-linecap="round" fill="none"/>
<path d="m60 116 40 0" stroke="#653a2b" stroke-width="5" stroke-linecap="round"/></svg>`);
const fixturePng=await sharp(design).png().toBuffer();
const jpg=await sharp(fixturePng).jpeg().toBuffer(),webp=await sharp(fixturePng).webp().toBuffer();
const details={name:'Neighborhood Supper',host:'Jules Romero',hostLine:'Bring a dish and meet a new neighbor.',location:'Long Beach, CA',
  eventDate:'2027-03-14',dateOverride:'Sunday supper'};
let browser:Awaited<ReturnType<typeof chromium.launch>>|undefined;
try{
  for(const [src,format] of [[fixturePng,'png'],[jpg,'jpeg'],[webp,'webp']] as const){
    const output=await decodeEventLogo(src.toString('base64'));
    const {width,height,format:out}=await sharp(output).metadata();
    assert.deepEqual([width,height,out],[512,512,'png'],format);
  }
  assert.equal((await send(guest,originalId,fixturePng)).status,403);
  assert.equal((await send(owner,'other-fixture',jpg)).status,403);
  assert.equal((await send(owner,originalId,design)).status,400);
  assert.equal((await send(owner,originalId,fixturePng.subarray(0,38))).status,400);
  assert.equal((await send(owner,originalId,Buffer.alloc(2*1024*1024+1))).status,400);
  assert.equal((await send(owner,originalId,undefined,{...details,eventDate:'2027-02-30'})).status,400);
  assert.equal(files.size,0);
  const bucket=(await sql.query<{public:boolean;file_size_limit:number;allowed_mime_types:string[]}>(
    `select public,file_size_limit,allowed_mime_types from storage.buckets where id='event-logos'`)).rows[0];
  assert.deepEqual([bucket.public,Number(bucket.file_size_limit),bucket.allowed_mime_types],[true,2*1024*1024,['image/png']]);
  await sql.exec(`create policy storage_test_allow on storage.objects for all to authenticated using(true) with check(true)`);
  await sql.exec(`insert into storage.objects(bucket_id,name) values('event-logos','test-object')`);
  await sql.exec('set role authenticated');
  await assert.rejects(sql.exec(`insert into storage.objects(bucket_id,name) values('event-logos','blocked')`),/row-level security/);
  assert.equal((await sql.query(`update storage.objects set name='blocked' where bucket_id='event-logos' returning id`)).rows.length,0);
  assert.equal((await sql.query(`delete from storage.objects where bucket_id='event-logos' returning id`)).rows.length,0);
  await sql.exec('reset role');
  const accepted=await send(orgHost,originalId,webp,details);
  assert.equal(accepted.status,200);assert.equal(accepted.data?.dateLabel,'Sunday supper');
  const initialPath=accepted.data?.eventLogoPath;
  assert.ok(initialPath?.startsWith(`${org}/${mainEvent}/`));
  await assert.rejects(deps.save(owner,originalId,null,true,`${org}/${otherEvent}/${randomUUID()}.png`,initialPath??null),/Invalid event logo/);
  const fakeRemote='https://untrusted.invalid/evil.svg';
  await newCaptureEvent(owner,{...accepted.data,eventLogoPath:`${org}/${otherEvent}/${randomUUID()}.png`,logoImage:fakeRemote,iconImage:fakeRemote});
  const publicMark=await readMark(token);
  assert.equal(publicMark?.eventLogoPath,initialPath);
  assert.ok(!JSON.stringify(publicMark).includes(fakeRemote));
  assert.equal((await fetch(`${origin}/api/event-logo?invite=${token}`,{redirect:'manual'})).headers.get('location'),deps.logoUrl(initialPath));
  console.log('PASS: image formats and resizing, spoofed/corrupt/oversized rejection, attendee and cross-event denials, direct Storage policies');

  await mkdir(reports,{recursive:true});
  browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE??'/repl/tools/bin/chromium',args:['--no-sandbox']});
  const mobile=await browser.newContext({viewport:{width:375,height:812},deviceScaleFactor:1,timezoneId:'America/Los_Angeles'});
  await browserSession(mobile);
  const invite=await mobile.newPage();invite.setDefaultTimeout(15_000);
  await invite.goto(`${origin}/i/${token}`);
  await invite.getByTestId('text-event-name').filter({hasText:details.name}).waitFor();
  await invite.getByText(details.hostLine).waitFor();
  await invite.waitForFunction(`Array.from(document.querySelectorAll('[data-testid="event-logo"]')).some(img=>img.complete&&img.naturalWidth>0)`);
  await invite.screenshot({path:resolve(reports,'invite-with-logo.png'),animations:'disabled'});
  await invite.getByTestId('button-continue').click();
  await invite.waitForURL('**/onboard?*');
  await invite.getByTestId('event-logo').first().waitFor();
  const hostCtx=await browser.newContext({viewport:{width:1366,height:1024},timezoneId:'America/Los_Angeles'});
  await browserSession(hostCtx,owner);
  const host=await hostCtx.newPage();host.setDefaultTimeout(15_000);
  const drawer=host.getByRole('region',{name:'Event details and logo'});
  await host.goto(`${origin}/org/events/${originalId}?tab=settings`);
  const date=drawer.getByLabel('Event date',{exact:true}),label=drawer.getByLabel('Date label (optional)');
  await date.waitFor();
  assert.equal(await date.getAttribute('type'),'date');
  assert.equal(await date.inputValue(),details.eventDate);
  await date.fill('2027-11-07');await label.fill('');
  await drawer.getByText('Sunday, November 7, 2027').waitFor();
  await drawer.getByLabel('Place',{exact:true}).fill('Pasadena');
  await drawer.locator('input[type=file]').setInputFiles({name:'replacement.jpg',mimeType:'image/jpeg',buffer:jpg});
  await drawer.getByRole('button',{name:'Save event details'}).click();
  await drawer.getByText('Event settings saved.').waitFor();
  const replaced=await readMark(token);
  const replacement=replaced?.eventLogoPath;
  assert.ok(replacement&&replacement!==initialPath&&!files.has(initialPath!));
  await host.reload();await date.waitFor();
  assert.equal(await date.inputValue(),'2027-11-07');
  assert.equal(await drawer.getByLabel('Place',{exact:true}).inputValue(),'Pasadena');
  assert.equal(await label.inputValue(),'');
  const cohostCtx=await browser.newContext();
  await browserSession(cohostCtx,orgHost);
  const cohost=await cohostCtx.newPage();
  await cohost.goto(`${origin}/org/events/${originalId}?tab=settings`);
  await cohost.getByRole('region',{name:'Event details and logo'}).getByLabel('Event date',{exact:true}).waitFor({timeout:15_000});
  assert.equal(await cohost.getByTestId('button-deactivate').count(),0);
  await cohostCtx.close();
  const attendeeCtx=await browser.newContext({viewport:{width:1366,height:960}});
  await browserSession(attendeeCtx,guest);
  const attendee=await attendeeCtx.newPage();
  await attendee.goto(`${origin}/profile`);
  const chip=attendee.getByTestId('list-joined-events').getByTestId('event-logo');
  await chip.waitFor({timeout:15_000});
  assert.ok((await chip.getAttribute('src'))?.endsWith(replacement));

  const brand={name:details.name,initials:'NS',image:deps.logoUrl(replacement)};
  for(const kind of ['introduction','introduced'] as const){
    const rendered=introductionEmail(kind,guest,{host:details.host,matchId:randomUUID(),conversationId:randomUUID(),
      reason:'Jules and Pat both want to start a neighborhood book swap.',brand,reply_to:'hello@isolated.invalid',to:account(guest).email,
      a:{id:guest,first_name:'Jules'},b:{id:outside,first_name:'Pat'}},'https://live.dream.inc/matches');
    assert.ok(rendered.html.includes(replacement)&&rendered.html.includes('Neighborhood Supper'));
    await writeFile(resolve(reports,`${kind}-event-branding.html`),rendered.html);
  }
  const welcome=membershipConfirmationMail({to:account(guest).email,firstName:'Jules',eventName:brand.name,brand},
    {from:'hello@dream.inc',matchesUrl:'https://live.dream.inc/matches'});
  assert.ok(welcome.html?.includes(replacement));
  await writeFile(resolve(reports,'welcome-event-branding.html'),welcome.html!);
  await drawer.getByRole('button',{name:'Remove logo'}).click();
  await drawer.getByRole('button',{name:'Save event details'}).click();
  await drawer.getByText('Event settings saved.').waitFor();
  assert.equal((await readMark(token))?.eventLogoPath,undefined);
  assert.ok(!files.has(replacement));
  const fallback=await fetch(`${origin}/api/event-logo?invite=${token}`,{redirect:'manual'});
  assert.equal(fallback.status,200);assert.equal(fallback.headers.get('content-type'),'image/png');
  await invite.goto(`${origin}/i/${token}?welcome=1`);
  await invite.getByText('NS',{exact:true}).waitFor();
  assert.equal((await sql.query<{n:number}>(`select count(*)::int n from scope_memberships m join scopes s on m.scope_id=s.id
    where s.event_id=$1 and m.person_id=$2`,[mainEvent,guest])).rows[0].n,1);
  console.log('PASS: real mobile invite and onboarding header, date picker and display label, refresh and attendee sidebar, replace/remove, email previews without transport');

  await host.goto(`${origin}/org/events/new`);
  const name=host.getByLabel('Event name',{exact:true});
  await name.fill('Elm Court Gathering');
  await host.getByLabel('Host name',{exact:true}).fill('Jules Romero');
  await host.getByLabel('One line from you to guests').fill('Bring a favorite snack to share.');
  await host.locator('input[type=file]').setInputFiles({name:'gathering.png',mimeType:'image/png',buffer:fixturePng});
  failUpload=true;
  await host.getByTestId('button-save-event').click();
  await host.getByText('Your event was saved. The logo was not. Try again or continue without a logo.').waitFor();
  await host.getByRole('button',{name:'Retry logo upload'}).click();
  await host.getByText('Elm Court Gathering is ready for guests.').waitFor();
  assert.ok((await readMark('elm-court-gathering'))?.eventLogoPath);
  assert.equal((await sql.query<{n:number}>(`select count(*)::int n from events where name='Elm Court Gathering'`)).rows[0].n,1);
  console.log('PASS: new event creation, upload retry on the same saved event, and share link');
}finally{
  await browser?.close();
  server.close();
  await sql.close();
}
