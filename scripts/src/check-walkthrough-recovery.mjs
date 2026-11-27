// Browser fixtures only. A native .click() represents an earlier fictional action without pausing the guide.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../../src/server/package.json',import.meta.url))('playwright');
const origin=process.env.DEMO_TEST_ORIGIN??'http://127.0.0.1:80';
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const checks=[],errors=[],blocked=[];
const context=await browser.newContext({viewport:{width:1512,height:789},reducedMotion:'reduce'});
context.setDefaultTimeout(20000);
await context.route('**/*',route=>{
  const r=route.request(),u=new URL(r.url());
  if(!['GET','HEAD'].includes(r.method())||/supabase\.|resend\./.test(u.hostname)||u.pathname.startsWith('/api/')){
    blocked.push(`${r.method()} ${u.pathname}`);return route.abort();
  }
  return route.continue();
});
const p=await context.newPage();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const layer=p.getByTestId('guide-pointer-layer');
const check=(name,ok)=>{assert(ok,name);checks.push(name);console.log(`PASS ${name}`);};
const key=()=>layer.evaluate(el=>`${el.dataset.stepId}/${el.dataset.beatId}`);
const settled=()=>p.waitForFunction(()=>{const l=document.querySelector('[data-testid="guide-pointer-layer"]');return l?.dataset.bindingReady==='true'&&l.dataset.phase==='settled';});
async function next(){
  const old=await key();await p.getByTestId('guide-pointer-next').click();
  await p.waitForFunction(old=>{const el=document.querySelector('[data-testid="guide-pointer-layer"]');return el&&`${el.dataset.stepId}/${el.dataset.beatId}`!==old;},old);
  await settled();
}
async function start(role){
  await p.keyboard.press('Escape');
  await p.goto(`${origin}/demo/coliving/${role==='organizer'?'org/events/e1':'matches'}`);
  await p.getByTestId('button-role-toggle').click();await p.getByTestId('button-start-tour').click();await settled();
}
async function reach(step,beat){
  for(let i=0;i<20;i++){await settled();if(await key()===`${step}/${beat}`)return;await next();}
  throw new Error(`Did not reach ${step}/${beat}`);
}
const waiting=()=>p.locator('[data-tour="waiting-suggestion-accept"]').count();
try{
  await p.goto(`${origin}/demo/coliving`);await p.getByTestId('button-welcome-organizer').click();await settled();
  await p.evaluate(()=>localStorage.setItem('dream-showcase-state-v1','{"replayIsolation":"keep"}'));
  await reach('matches','accept');
  check('Willow starts with two waiting suggestions',await waiting()===2);
  await next();
  check('Accept really saves exactly one fictional decision',await p.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('dream-showcase-state-coliving-v3')).matchStatus).filter(v=>v==='accepted').length===1));
  await p.keyboard.press('Escape');await p.getByTestId('button-role-toggle').click();await p.getByTestId('show-me-decide').click();await settled();
  check('Show me restores both waiting suggestions',await waiting()===2);
  await start('attendee');await reach('matches','yes');await next();
  check('Maya really says yes',await p.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('dream-showcase-state-coliving-v3')).demoConsents??{}).filter(Boolean).length===1));
  await p.keyboard.press('Escape');await p.getByTestId('button-role-toggle').click();await p.getByTestId('show-me-yes').click();await settled();
  check('Show me restores Owen waiting on Maya',await p.locator('[data-tour="guide-intro-yes"]').isVisible());
  check('Other pack fixtures stay untouched',await p.evaluate(()=>localStorage.getItem('dream-showcase-state-v1')==='{"replayIsolation":"keep"}'));
  await start('organizer');await reach('matches','accept');
  // Make the current action genuinely stale, using its real handler before the guide presses it.
  await p.locator('[data-guide-locked] [data-tour="waiting-suggestion-accept"]').evaluate(el=>el.click());
  await p.waitForFunction(()=>document.querySelectorAll('[data-tour="waiting-suggestion-accept"]').length===1);
  await p.getByTestId('guide-pointer-next').click();await settled();
  check('Missing click target restores seed and its setup',await waiting()===2&&await key()==='matches/page');
  await reach('matches','accept');
  await p.locator('[data-guide-locked] [data-tour="waiting-suggestion-accept"]').evaluate(el=>el.click());
  await p.waitForFunction(()=>document.querySelectorAll('[data-tour="waiting-suggestion-accept"]').length===1);
  await p.getByTestId('guide-pointer-next').click();
  await p.waitForFunction(()=>document.querySelector('[data-testid="guide-pointer-layer"]')?.dataset.phase==='missing');
  check('Recovery retries only once for a stale click',await waiting()===1);
  check('No outcome badge becomes a click target',await p.locator('[data-guide-cursor-target]').count()===0&&await p.getByTestId('guide-section-ring').count()===0);
  assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
  console.log(`Passed ${checks.length} recovery checks, no browser errors or live requests.`);
}finally{
  await writeFile('generated-artifacts/demo-walkthrough/recovery-report.json',JSON.stringify({checks,errors,blocked},null,2));
  await browser.close();
}
