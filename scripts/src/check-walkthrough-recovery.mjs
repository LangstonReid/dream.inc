// Isolated browser fixtures only. No API, mail or production traffic is permitted.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../../src/server/package.json',import.meta.url))('playwright');
const origin=process.env.DEMO_TEST_ORIGIN??'http://127.0.0.1:80';
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const checks=[],errors=[],blocked=[];
const context=await browser.newContext({viewport:{width:1512,height:789}});
context.setDefaultTimeout(15000);
await context.route('**/*',route=>{
  const r=route.request(),u=new URL(r.url());
  if(!['GET','HEAD'].includes(r.method())||/supabase\.|resend\./.test(u.hostname)||u.pathname.startsWith('/api/')){
    blocked.push(`${r.method()} ${u.pathname}`);return route.abort();
  }
  return route.continue();
});
const p=await context.newPage();
p.on('pageerror',e=>errors.push(e.message));
p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const layer=p.getByTestId('guide-pointer-layer');
const check=(name,ok)=>{assert(ok,name);checks.push(name);console.log(`PASS ${name}`);};
async function at(step,beat){
  await p.waitForFunction(({step,beat})=>{
    const l=document.querySelector('[data-testid="guide-pointer-layer"]');
    return l?.dataset.stepId===step&&l.dataset.beatId===beat&&l.dataset.phase==='settled';
  },{step,beat});
}
async function next(step,beat){await p.getByTestId('guide-pointer-next').click();await at(step,beat);}
async function start(role,step){
  await p.keyboard.press('Escape');
  await layer.waitFor({state:'detached'});
  await p.goto(`${origin}/demo/coliving/${role==='organizer'?'org/events/e1':'matches'}`);
  await p.getByTestId('button-role-toggle').click();
  await p.getByTestId('button-start-tour').click();
  await at(role==='organizer'?'join':'invite',role==='organizer'?'link':'welcome');
  // Use real controls, not a dynamic import that can create a second Vite module
  // instance after a hot update and mutate an unrelated in-memory guide store.
  for(let i=0;i<25;i++){
    await p.waitForFunction(()=>document.querySelector('[data-testid="guide-pointer-layer"]')?.dataset.phase==='settled');
    if(await layer.getAttribute('data-step-id')===step)return;
    const old=await layer.evaluate(el=>`${el.dataset.stepId}/${el.dataset.beatId}`);
    await p.getByTestId('guide-pointer-next').click();
    await p.waitForFunction(old=>{
      const el=document.querySelector('[data-testid="guide-pointer-layer"]');
      return el&&`${el.dataset.stepId}/${el.dataset.beatId}`!==old;
    },old);
  }
  throw new Error(`Did not reach ${role} ${step}`);
}
const waiting=()=>p.locator('[data-tour="waiting-suggestion-accept"]').count();
async function accept(){
  await at('suggestions','score');await next('suggestions','reason');await next('suggestions','accept');
  check('Click beat binds an actual Accept button',await p.locator('[data-guide-cursor-target]').getAttribute('data-tour')==='waiting-suggestion-accept');
  await next('accepted','result');
  check('Real fictional accept leaves one suggestion waiting',await waiting()===1);
}
try{
  await p.goto(`${origin}/demo/coliving`);
  await p.getByTestId('button-welcome-organizer').click();
  await at('join','link');
  // Do not touch another pack's persisted fixtures, welcome or seen preferences.
  await p.evaluate(()=>localStorage.setItem('dream-showcase-state-v1','{"replayIsolation":"keep"}'));
  await start('organizer','suggestions');await accept();
  await p.keyboard.press('Escape');await p.getByTestId('button-role-toggle').click();
  await p.getByTestId('show-me-decide').click();await at('q-decide','answer');
  check('Show me restores both waiting suggestions',await waiting()===2);

  await start('attendee','yes');await at('yes','say');await next('yes','open');
  check('Maya really says yes',await p.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('dream-showcase-state-coliving-v3')).demoConsents??{}).length===1));
  await p.keyboard.press('Escape');await p.getByTestId('button-role-toggle').click();
  await p.getByTestId('show-me-yes').click();await at('q-yes','answer');
  check('Show me restores Owen waiting on Maya',await p.locator('[data-tour="guide-intro-yes"]').isVisible());
  check('Other pack fixtures stay untouched',await p.evaluate(()=>localStorage.getItem('dream-showcase-state-v1')==='{"replayIsolation":"keep"}'));

  await start('organizer','suggestions');await accept();
  // Go back to the click beat after its real button has become an outcome badge.
  await p.getByTestId('guide-pointer-back').click();await at('suggestions','score');
  check('Missing click target restores seed and replays its setup',await waiting()===2);
  await accept();await p.getByTestId('guide-pointer-back').click();
  await p.waitForFunction(()=>document.querySelector('[data-testid="guide-pointer-layer"]')?.dataset.phase==='missing');
  check('Recovery retries only once for this beat',await waiting()===1);
  check('An accepted badge never becomes a click target',await p.locator('[data-guide-cursor-target]').count()===0&&await p.getByTestId('guide-section-ring').count()===0);
  assert.deepEqual(errors,[],'Browser errors');assert.deepEqual(blocked,[],'Live requests');
  console.log(`Passed ${checks.length} recovery checks, no browser errors or live requests.`);
}catch(error){
  console.error(await p.evaluate(()=>({url:location.href,layer:document.querySelector('[data-testid="guide-pointer-layer"]')?.outerHTML.slice(0,1000)})));
  throw error;
}finally{
  await writeFile('generated-artifacts/demo-walkthrough/recovery-report.json',JSON.stringify({checks,errors,blocked},null,2));
  await browser.close();
}
