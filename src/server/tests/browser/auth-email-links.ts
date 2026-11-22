// Run after building Dream with BASE_PATH=/ and public Supabase configuration.
// Uses admin-generated links for isolated, reserved-domain accounts, never SMTP.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {extname,resolve,sep} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createClient,type GenerateLinkParams} from '@supabase/supabase-js';
import {chromium,type Browser,type Route} from 'playwright';

const project=new URL(process.env.SUPABASE_URL??'');
assert.match(project.hostname,/^[a-z0-9]+\.supabase\.co$/);
const adminKey=process.env.SUPABASE_SERVICE_ROLE_KEY,publicKey=process.env.SUPABASE_PUBLISHABLE_KEY;
const managementKey=process.env.SUPABASE_ACCESS_TOKEN;
assert.ok(adminKey&&publicKey&&managementKey,'Test requires server credentials and a read-only safety check');
const config=await fetch(`https://api.supabase.com/v1/projects/${project.hostname.split('.')[0]}/config/auth`,{headers:{Authorization:`Bearer ${managementKey}`}});
assert.ok(config.ok,'Could not confirm test email safety settings');
const safety=await config.json() as Record<string,unknown>;
assert.ok(!safety.hook_send_email_enabled&&!safety.mailer_notifications_password_changed_enabled
  &&!safety.mailer_notifications_email_changed_enabled,'Refusing hosted test with automatic security emails enabled');
const authOptions={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
const admin=createClient(project.origin,adminKey,{auth:authOptions}).auth.admin;
const testUserIds=new Set<string>();
const tag=randomUUID().slice(0,12);
const oldPassword=`Before!${tag}`,newPassword=`After!${tag}`;
const root=resolve(import.meta.dirname,'../../../..');
const web=resolve(root,'artifacts/dream/dist/public');
assert.ok((await readFile(resolve(web,'index.html'),'utf8')).includes('id="root"'),'Build Dream before running this regression');
const staticServer=createServer(async(req,res)=>{
  const pathname=new URL(req.url??'/','http://127.0.0.1').pathname;
  const types:Record<string,string>={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'};
  const path=resolve(web,pathname==='/index.html'||pathname.startsWith('/assets/')?`.${pathname}`:'index.html');
  try{
    assert.ok(path.startsWith(`${web}${sep}`));
    const data=await readFile(path);
    res.writeHead(200,{'content-type':types[extname(path)]??'application/octet-stream'}).end(data);
  }catch{res.writeHead(404).end();}
});
await new Promise<void>(ok=>staticServer.listen(0,'127.0.0.1',ok));
const origin=`http://127.0.0.1:${(staticServer.address() as {port:number}).port}`;
const temp=mkdtempSync(resolve(tmpdir(),'dream-auth-templates-'));
const renderer=resolve(temp,'render-auth-email');
let browser:Browser|undefined;
const safeNames=new Map<string,'guest'|'host'>();
const log=(line:string)=>console.log(line);

async function seed(email:string) {
  const created=await admin.createUser({email,password:oldPassword,email_confirm:true});
  assert.ok(!created.error&&created.data.user,'Could not create isolated test user');
  testUserIds.add(created.data.user.id);
}
function render(template:string,data:Record<string,string>) {
  const result=spawnSync(renderer,[resolve(root,'supabase/templates',`${template}.html`)],{input:JSON.stringify(data),encoding:'utf8'});
  assert.equal(result.status,0,`Could not render ${template}`);
  const match=result.stdout.match(/href="([^"]+)"/);
  assert.ok(match,'Rendered email has an action');
  return {link:match[1].replaceAll('&amp;','&').replaceAll('&#43;','+'),html:result.stdout};
}
async function mail(template:string,params:GenerateLinkParams) {
  const result=await admin.generateLink(params);
  assert.ok(!result.error&&result.data.user&&result.data.properties,'Could not generate an isolated link');
  testUserIds.add(result.data.user.id);
  const properties=result.data.properties;
  assert.equal(new URL(properties.action_link).pathname,'/auth/v1/verify','The provider default would consume on GET');
  const out=render(template,{SiteURL:origin,RedirectTo:params.options?.redirectTo??'',TokenHash:properties.hashed_token,
    Token:properties.email_otp,Email:params.email});
  assert.ok(out.html.includes(`<strong>${properties.email_otp}</strong>`),'Email renders the fallback code');
  const url=new URL(out.link);
  assert.equal(url.origin,origin);
  assert.ok(url.hash&&!url.searchParams.has('token_hash')&&!url.searchParams.has('email'));
  assert.ok(new URLSearchParams(url.hash.slice(1)).get('token_hash')===properties.hashed_token,'Template embeds the exact hash');
  assert.ok(new URLSearchParams(url.hash.slice(1)).get('email')===params.email,'Template prefills the exact receiving email');
  // Two actual HTTP navigation GETs, deliberately without cookies or JS.
  for(let i=0;i<2;i++){
    const get=await fetch(url,{redirect:'manual'});
    assert.equal(get.status,200,'A scanner sees a normal landing page, not a verification redirect');
    assert.ok((await get.text()).includes('id="root"'));
  }
  return {link:out.link,user:result.data.user.id,code:properties.email_otp};
}
function response(route:Route,body:unknown,status=200) {
  return route.fulfill({status,contentType:'application/json',body:JSON.stringify(body),headers:{
    'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'*',
  }});
}
async function open(mode?:'resend'|'rate-limit') {
  const ctx=await browser!.newContext();
  let verifies=0,requests=0;
  await ctx.route('**/*',async route=>{
    const r=route.request(),url=new URL(r.url());
    if(url.origin===project.origin&&url.pathname.startsWith('/auth/v1/')){
      if(r.method()==='OPTIONS')return response(route,{});
      if(/\/(?:recover|resend|otp|signup|invite)$/.test(url.pathname)){
        requests++;
        // This hard block ensures even a regression cannot send real mail.
        if(mode&&url.pathname.endsWith('/recover'))return mode==='rate-limit'
          ? response(route,{code:'over_email_send_rate_limit',message:'Slow down'},429):response(route,{});
        return response(route,{code:'test_blocks_outbound_mail',message:'Test blocks outbound mail'},400);
      }
      if(url.pathname.endsWith('/verify'))verifies++;
      return route.continue();
    }
    if(url.origin===origin&&url.pathname==='/api/capture'){
      const header=await r.headerValue('authorization');
      const account=header?JSON.parse(Buffer.from(header.split('.')[1],'base64url').toString()).sub as string:'';
      const role=safeNames.get(account);
      const action=r.postDataJSON().action;
      if(action==='load'){
        const date=new Date().toISOString(),eid='test-auth-room';
        const data={id:eid,token:eid,name:'Test room',active:true,palette:'amber',mark:'TR',host:'Test host',type:'Dinner'};
        return response(route,{data:{events:role?[{id:eid,token:eid,active:true,data,owner_id:role==='host'?account:'test-host'}]:[],
          members:role==='guest'?[{event_id:eid,user_id:account,first_name:'Test',last_name:'Guest',email:'',
            data:{eventId:eid,completedAt:date,mode:'typed',profile:{dreams:[],gives:[]}}}]:[],profile:{},preferences:{}}});
      }
      return response(route,{data:[]});
    }
    return url.origin===origin?route.continue():route.abort();
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(20_000);
  return {ctx,page,verifies:()=>verifies,requests:()=>requests};
}

try{
  const build=spawnSync('go',['build','-o',renderer,resolve(import.meta.dirname,'render-auth-email.go')],{encoding:'utf8'});
  assert.equal(build.status,0,'Go is required to render the exact templates');
  const sample={SiteURL:origin,RedirectTo:`${origin}/auth/callback?flow=email_change`,TokenHash:'testhash',Token:'012345',Email:'old+tag@example.com',SendingTo:'new+tag@example.com'};
  const emailChange=new URL(render('email-change',sample).link);
  const emailChangeFields=new URLSearchParams(emailChange.hash.slice(1));
  assert.equal(emailChangeFields.get('email'),'new+tag@example.com');
  assert.equal(emailChangeFields.get('current_email'),'old+tag@example.com');
  assert.equal(new URL(render('invite',{...sample,RedirectTo:''}).link).pathname,'/auth/callback');

  browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE??'/repl/tools/bin/chromium',args:['--no-sandbox']});

  const guest=`dream-auth-${tag}+guest@example.com`;
  await seed(guest);
  const reset=await mail('recovery',{type:'recovery',email:guest,options:{redirectTo:`${origin}/auth/callback?flow=recovery`}});
  safeNames.set(reset.user,'guest');
  const recovery=await open();
  await recovery.page.goto(reset.link);
  const resetButton=recovery.page.getByRole('button',{name:'Reset my password',exact:true});
  await resetButton.waitFor();
  assert.equal(recovery.verifies(),0,'Even an ordinary browser opening the link does not spend it');
  await resetButton.click();
  await recovery.page.getByLabel('New password',{exact:true}).fill(newPassword);
  await recovery.page.getByLabel('Confirm password',{exact:true}).fill(newPassword);
  await recovery.page.getByRole('button',{name:'Show passwords'}).click();
  assert.equal(await recovery.page.getByLabel('New password',{exact:true}).getAttribute('type'),'text');
  await recovery.page.getByRole('button',{name:'Hide passwords'}).click();
  await recovery.page.getByRole('button',{name:'Update password',exact:true}).click();
  await recovery.page.getByText('Password updated. You are signed in.',{exact:true}).waitFor();
  await recovery.page.waitForURL('**/matches');
  assert.equal(recovery.verifies(),1);
  assert.equal(recovery.requests(),0);
  // Revoke the actual session issued to the browser, then sign in from the UI.
  const token=await recovery.page.evaluate(()=>{
    const key=Object.keys(localStorage).find(k=>/^sb-.*-auth-token$/.test(k));
    return key?JSON.parse(localStorage.getItem(key)??'{}').access_token:'';
  });
  assert.ok(token);
  assert.ok(!(await admin.signOut(token,'global')).error,'Actual session revoked');
  await recovery.ctx.close();
  const again=await open();
  await again.page.goto(`${origin}/signin`);
  await again.page.getByLabel('Email',{exact:true}).fill(guest);
  await again.page.getByLabel('Password',{exact:true}).fill(newPassword);
  await again.page.getByRole('button',{name:'Sign in',exact:true}).click();
  await again.page.waitForURL('**/matches');
  assert.equal(again.requests(),0);
  await again.ctx.close();
  log('PASS recovery: two scanner GETs, explicit verification, guest destination, sign-out and sign-in with the new password');

  const signup=await mail('confirmation',{type:'signup',email:`dream-auth-${tag}+signup@example.com`,password:oldPassword,
    options:{redirectTo:`${origin}/auth/callback?flow=signup&next=%2Fonboard%3Fe%3Dtest-auth-room%26resume%3D1`}});
  const confirmation=await open();
  await confirmation.page.goto(signup.link);
  const confirm=confirmation.page.getByRole('button',{name:'Confirm my email',exact:true});
  await confirm.waitFor();
  assert.equal(confirmation.verifies(),0);
  await confirm.click();
  await confirmation.page.waitForURL('**/onboard?e=test-auth-room&resume=1');
  assert.equal(confirmation.verifies(),1);
  const verifiedUser=await admin.getUserById(signup.user);
  assert.ok(verifiedUser.data.user?.email_confirmed_at,'Supabase has verified the email');
  assert.equal(confirmation.requests(),0);
  await confirmation.ctx.close();
  log('PASS signup: two scanner GETs, explicit verification, original invite destination');

  const host=`dream-auth-${tag}+host@example.com`;
  await seed(host);
  const code=await mail('recovery',{type:'recovery',email:host,options:{redirectTo:`${origin}/auth/callback?flow=recovery&intent=create`}});
  safeNames.set(code.user,'host');
  const create=await open();
  await create.page.goto(code.link);
  await create.page.getByRole('heading',{name:'Create your password',exact:true}).waitFor();
  assert.equal(create.verifies(),0);
  await create.page.getByText('Enter the code from your email',{exact:true}).click();
  assert.ok(await create.page.getByLabel('Email',{exact:true}).inputValue()===host,'Code fallback prefills the email');
  await create.page.getByLabel('Code from your email',{exact:true}).fill(code.code);
  await create.page.getByRole('button',{name:'Verify and continue',exact:true}).click();
  await create.page.getByLabel('New password',{exact:true}).fill(newPassword);
  await create.page.getByLabel('Confirm password',{exact:true}).fill(newPassword);
  await create.page.getByRole('button',{name:'Update password',exact:true}).click();
  await create.page.getByText('Password updated. You are signed in.',{exact:true}).waitFor();
  await create.page.waitForURL('**/org');
  assert.equal(create.verifies(),1);
  assert.equal(create.requests(),0);
  await create.ctx.close();
  log('PASS code fallback: prefilled email, create-password route, organizer destination');

  const magic=await mail('magic-link',{type:'magiclink',email:host,options:{redirectTo:`${origin}/auth/callback?flow=signin`}});
  const signin=await open();
  await signin.page.goto(magic.link);
  const signinButton=signin.page.getByRole('button',{name:'Sign me in',exact:true});
  await signinButton.waitFor();
  assert.equal(signin.verifies(),0);
  await signinButton.click();
  await signin.page.waitForURL('**/org');
  assert.equal(signin.verifies(),1);
  assert.equal(signin.requests(),0);
  await signin.ctx.close();
  log('PASS magic link: two scanner GETs and one explicit verification');

  for(const mode of ['resend','rate-limit'] as const){
    const expired=await open(mode);
    await expired.page.goto(reset.link);
    const button=expired.page.getByRole('button',{name:'Reset my password',exact:true});
    await button.waitFor();
    assert.equal(expired.requests(),0);
    await button.click();
    const text=mode==='resend'?`That link has already been used or has expired. We just sent a new one to ${guest}.`:'A new link is on its way. Give it a minute.';
    await expired.page.getByText(text,{exact:true}).waitFor();
    await expired.page.reload();
    await expired.page.getByRole('button',{name:'Email me a new link',exact:true}).click();
    await expired.page.getByRole('status').filter({hasText:'A new link is on its way.'}).waitFor();
    assert.equal(expired.requests(),1,'A used link makes one replacement request, with cooldown on retry');
    await expired.ctx.close();
  }
  log('PASS expired link: one intercepted resend, rate-limit copy, no mail sent');
}finally{
  await browser?.close();
  staticServer.close();
  rmSync(temp,{recursive:true,force:true});
  const removals=await Promise.all([...testUserIds].map(id=>admin.deleteUser(id)));
  assert.ok(removals.every(result=>!result.error),'Clean up isolated auth fixtures');
}
