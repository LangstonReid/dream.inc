// Browser-local prototype checks. No live services or mutation requests are permitted.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const require=createRequire(new URL('../../src/server/package.json',import.meta.url));
const {chromium}=require('playwright');
const origin=process.env.DEMO_TEST_ORIGIN??'http://127.0.0.1:80';
const path='/demo/coliving/org/events/e1?tab=matches&pointer=1';
const out='generated-artifacts/guide-pointer';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH??'/repl/tools/bin/chromium',args:['--no-sandbox']});
const checks=[],errors=[],forbidden=[];
const check=(name,ok)=>{assert.ok(ok,name);checks.push(name);console.log(`PASS ${name}`);};
async function context(width=1440,reducedMotion='reduce'){
  const c=await browser.newContext({viewport:{width,height:width===1440?789:812},reducedMotion});
  c.setDefaultTimeout(10000);
  await c.route('**/*',r=>{
    const q=r.request(),u=new URL(q.url());
    if(!['GET','HEAD'].includes(q.method())||u.hostname.includes('supabase.')||u.hostname.includes('resend.')||u.pathname.startsWith('/api/')){
      forbidden.push(`${q.method()} ${u.pathname}`);return r.abort();
    }
    return r.continue();
  });
  c.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});});
  return c;
}
const overlap=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
async function ready(p){await p.goto(origin+path);await p.getByTestId('guide-pointer-bubble').waitFor();await p.waitForTimeout(900);}
async function placement(p,label){
  const target=p.locator('[data-tour="waiting-suggestion-accept"]').first();
  const bubble=p.getByTestId('guide-pointer-bubble'),arrow=p.getByTestId('guide-pointer-arrow');
  const b=await bubble.boundingBox(),t=await target.boundingBox(),a=await arrow.boundingBox(),size=p.viewportSize();
  check(`${label}: bubble stays inside the viewport`,b&&b.x>=0&&b.y>=0&&b.x+b.width<=size.width+1&&b.y+b.height<=size.height+1);
  check(`${label}: bubble does not hide Accept`,!overlap(b,t));
  check(`${label}: pointer rests outside Accept`,!overlap(a,t));
  check(`${label}: arrow is small`,a.width<=26&&a.height<=26);
  check(`${label}: Accept remains reachable`,await target.evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el;}));
  check(`${label}: normal cursor stays enabled`,await p.locator('body').evaluate(el=>getComputedStyle(el).cursor!=='none'));
  check(`${label}: layer is click-through`,await p.getByTestId('guide-pointer-layer').evaluate(el=>getComputedStyle(el).pointerEvents==='none'));
  check(`${label}: controls accept clicks`,await p.getByTestId('guide-pointer-next').evaluate(el=>getComputedStyle(el).pointerEvents==='auto'));
  check(`${label}: one step only`,(await bubble.innerText()).includes('1')&&await p.getByTestId('guide-pointer-back').isDisabled());
  check(`${label}: no old corner card or welcome`,!await p.getByTestId('demo-tour-card').count()&&!await p.getByTestId('demo-welcome').count());
  check(`${label}: plain copy`,!/[—]|\b(?:AI|algorithm|model|generated)\b/.test(await bubble.innerText()));
  await p.screenshot({path:`${out}/${label}.png`});
  return target;
}
try{
  const desktop=await context(),p=await desktop.newPage();
  await ready(p);await placement(p,'desktop');
  const first=p.locator('[data-tour="waiting-suggestion-accept"]').first();
  const originalId=await first.getAttribute('data-testid');
  const pendingBefore=await p.locator('[data-tour="waiting-suggestion-accept"]').count();
  await p.getByTestId('guide-pointer-next').focus();
  await p.keyboard.press('Enter');
  await p.getByTestId(originalId).waitFor({state:'detached'});
  check('Next invokes the real local acceptance',await p.locator('[data-tour="waiting-suggestion-accept"]').count()===pendingBefore-1);
  await p.getByTestId('guide-pointer-layer').waitFor({state:'hidden'});
  check('Acceptance finishes rather than jumping to the next suggestion',!await p.getByTestId('guide-pointer-layer').count());
  await p.reload();await p.getByTestId('guide-pointer-bubble').waitFor();await p.waitForTimeout(900);
  const second=p.locator('[data-tour="waiting-suggestion-accept"]').first();
  await second.click();await p.getByTestId('guide-pointer-layer').waitFor({state:'hidden'});
  check('Clicking Accept directly also finishes the guide',!await p.getByTestId('guide-pointer-layer').count());
  await p.reload();
  check('An empty waiting list never invents a target',!await p.locator('[data-tour="waiting-suggestion-accept"]').count());
  await desktop.close();

  const mobile=await context(375),phone=await mobile.newPage();
  await ready(phone);await placement(phone,'mobile');
  await phone.evaluate(()=>window.scrollBy(0,45));await phone.waitForTimeout(180);
  await placement(phone,'mobile-scrolled');
  await phone.setViewportSize({width:640,height:850});await phone.waitForTimeout(300);
  await placement(phone,'resized');
  const before=await phone.locator('[data-tour="waiting-suggestion-accept"]').count();
  await phone.getByTestId('guide-pointer-close').click();await phone.waitForTimeout(500);
  check('Close never accepts a suggestion',await phone.locator('[data-tour="waiting-suggestion-accept"]').count()===before);
  check('Close removes the pointer',!await phone.getByTestId('guide-pointer-layer').count());
  await mobile.close();

  const animated=await context(1440,'no-preference'),moving=await animated.newPage();
  await moving.addInitScript(()=>{
    window.__guideMotionPoints=[];
    const start=performance.now();
    const sample=()=>{
      const layer=document.querySelector('[data-testid="guide-pointer-layer"]');
      const arrow=document.querySelector('[data-testid="guide-pointer-arrow"]');
      if(layer?.dataset.phase==='travelling'&&arrow){const r=arrow.getBoundingClientRect();window.__guideMotionPoints.push({x:r.x,y:r.y,ms:performance.now()});}
      if(performance.now()-start<10000&&layer?.dataset.phase!=='settled')requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await moving.goto(origin+path);
  await moving.getByTestId('guide-pointer-bubble').waitFor();
  const points=await moving.evaluate(()=>window.__guideMotionPoints);
  const a=points[0],z=points.at(-1),length=Math.hypot(z.x-a.x,z.y-a.y)||1;
  const bow=Math.max(...points.map(p=>Math.abs((z.x-a.x)*(a.y-p.y)-(a.x-p.x)*(z.y-a.y))/length));
  check('Travel follows a visible curved path',bow>2);
  await moving.waitForFunction(()=>document.querySelector('[data-testid="guide-pointer-layer"]')?.getAttribute('data-phase')==='settled');
  check('Target pulses once',await moving.getByTestId('guide-pointer-ring').evaluate(el=>getComputedStyle(el).animationIterationCount==='1'));
  check('Words finish fading in about 400ms',await moving.getByTestId('guide-pointer-body').evaluate(el=>{
    const words=[...el.querySelectorAll('.gp-word')];return words.length<=18&&words.every(w=>{const s=getComputedStyle(w);return (parseFloat(s.animationDuration)+parseFloat(s.animationDelay))*1000<=420;});
  }));
  const waiting=await moving.locator('[data-tour="waiting-suggestion-accept"]').count();
  await moving.getByTestId('guide-pointer-next').click();
  await moving.getByTestId('guide-pointer-ripple').waitFor();
  check('Next shows a click ripple before accepting',await moving.locator('[data-tour="waiting-suggestion-accept"]').count()===waiting);
  await moving.getByTestId('guide-pointer-close').click();await moving.waitForTimeout(400);
  check('Closing during the ripple cancels the pending click',await moving.locator('[data-tour="waiting-suggestion-accept"]').count()===waiting);
  await animated.close();

  const isolated=await context(),q=await isolated.newPage();
  await q.goto(origin+'/demo/coliving/org/events/e1?tab=matches');
  check('Without the flag the original welcome remains',await q.getByTestId('demo-welcome').isVisible()&&!await q.getByTestId('guide-pointer-layer').count());
  await q.getByTestId('button-welcome-organizer').click();await q.getByTestId('demo-tour-card').waitFor();
  check('Without the flag the original tour still works',await q.getByTestId('demo-tour-card').isVisible());
  await q.goto(origin+'/demo/org/events/e2?tab=matches&pointer=1');
  check('The flag cannot enable this in the default pack',!await q.getByTestId('guide-pointer-layer').count());
  await q.goto(origin+'/demo/coliving/matches?pointer=1');
  check('The pointer never appears in Resident view',!await q.getByTestId('guide-pointer-layer').count());
  await isolated.close();
  check('No live services or write requests',forbidden.length===0);
  check('No browser errors',errors.length===0);
}finally{
  await writeFile(`${out}/checks.json`,JSON.stringify({checks,errors,forbidden},null,2));
  await browser.close();
}
console.log(`${checks.length} pointer checks passed.`);
