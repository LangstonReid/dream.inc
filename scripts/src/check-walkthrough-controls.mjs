import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const require=createRequire(new URL('../../src/server/package.json',import.meta.url));
const {chromium}=require('playwright'),sharp=require('sharp');
const out='generated-artifacts/demo-walkthrough';
await mkdir(out,{recursive:true});
const image=await sharp('artifacts/dream/public/images/demo-guide-cursor.png').ensureAlpha().raw().toBuffer({resolveWithObject:true});
assert.equal(image.data[3],0,'Cursor background must be transparent');
assert(image.data.some((v,i)=>i%4===3&&v>240),'Cursor foreground must remain visible');
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const checks=[],errors=[],blocked=[];
const ctx=await browser.newContext({viewport:{width:1512,height:789},reducedMotion:'reduce'});
ctx.setDefaultTimeout(15000);
await ctx.route('**/*',route=>{
  const r=route.request(),u=new URL(r.url());
  if(!['GET','HEAD'].includes(r.method())||/supabase\.|resend\./.test(u.hostname)||u.pathname.startsWith('/api/')){
    blocked.push(`${r.method()} ${u.pathname}`);return route.abort();
  }
  return route.continue();
});
const p=await ctx.newPage();
p.on('pageerror',e=>errors.push(e.message));
p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const key=()=>p.getByTestId('guide-pointer-layer').evaluate(el=>`${el.dataset.stepId}/${el.dataset.beatId}`);
async function settled(){await p.waitForFunction(()=>document.querySelector('[data-testid="guide-pointer-layer"]')?.dataset.phase==='settled');}
const check=(name,ok)=>{assert(ok,name);checks.push(name);console.log(`PASS ${name}`);};
try{
  await p.goto((process.env.DEMO_TEST_ORIGIN??'http://127.0.0.1:80')+'/demo/coliving');
  await p.getByTestId('button-welcome-attendee').click();await settled();
  const first=await key();
  await p.keyboard.press('ArrowRight');await p.waitForFunction(old=>{const l=document.querySelector('[data-testid="guide-pointer-layer"]');return`${l?.dataset.stepId}/${l?.dataset.beatId}`!==old;},first);await settled();
  check('Arrow Right advances a beat',await key()!==first);
  await p.keyboard.press('ArrowLeft');await settled();check('Arrow Left goes back',await key()===first);
  check('Reduced motion disables bobbing',await p.locator('.wt-bob').evaluate(el=>getComputedStyle(el).animationName)==='none');
  check('Reduced motion uses fades, not sliding widget transitions',await p.getByTestId('guide-widget').evaluate(el=>getComputedStyle(el).transitionProperty)==='opacity');
  await p.getByTestId('guide-pointer-play').click();await p.getByTestId('guide-widget').hover();
  await p.waitForTimeout(5400);check('Hover pauses automatic progress',await key()===first);
  await p.mouse.move(5,5);
  await p.waitForFunction(old=>{const l=document.querySelector('[data-testid="guide-pointer-layer"]');return`${l?.dataset.stepId}/${l?.dataset.beatId}`!==old;},first,{timeout:8000});await settled();
  check('Play advances after leaving the widget',await key()!==first);
  await p.keyboard.press('p');check('A key pauses Play',await p.getByTestId('guide-pointer-play').getAttribute('aria-pressed')==='false');
  await p.keyboard.press('ArrowLeft');await settled();
  await p.locator('[data-tour="guide-invite"]').click();
  await p.getByTestId('guide-pointer-resume').waitFor();
  check('An independent click offers Resume',await p.getByTestId('guide-cursor').getAttribute('data-state')==='aside');
  await p.getByTestId('guide-pointer-resume').click();await settled();
  check('Resume restores the same beat',await key()===first);
  await p.keyboard.press('Escape');check('Escape exits',await p.getByTestId('guide-widget').count()===0);
  // Observe real rendered cursor frames, not just the path helper.
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.evaluate(async()=>{(await import('/src/components/demo/demo-config.ts')).startTour('attendee');});
  await settled();
  await p.evaluate(()=>{
    window.__walkFrames=[];
    const end=performance.now()+2300;
    const sample=()=>{
      const layer=document.querySelector('[data-testid="guide-pointer-layer"]'),cursor=document.querySelector('[data-testid="guide-cursor"]');
      if(cursor&&layer){const r=cursor.getBoundingClientRect();window.__walkFrames.push({phase:layer.dataset.phase,x:r.x,y:r.y,t:performance.now()});}
      if(performance.now()<end)requestAnimationFrame(sample);
    };requestAnimationFrame(sample);
  });
  await p.keyboard.press('ArrowRight');await settled();await p.waitForTimeout(1200);
  const moving=await p.evaluate(()=>window.__walkFrames.filter(f=>f.phase==='travelling'));
  check('Normal motion travels through rendered intermediate frames',moving.length>=5);
  const a=moving[0],z=moving.at(-1),d=Math.hypot(z.x-a.x,z.y-a.y);
  check('The rendered flight is curved',d>20&&moving.some(v=>Math.abs((z.x-a.x)*(a.y-v.y)-(a.x-v.x)*(z.y-a.y))/d>1));
  await p.screenshot({path:`${out}/controls-cursor.png`});
  await p.keyboard.press('Escape');
  check('No production, email or mutation requests',blocked.length===0);
  check('No browser errors',errors.length===0);
  await writeFile(`${out}/controls.json`,JSON.stringify({checks,errors,blocked,moving},null,2));
}finally{await browser.close();}
