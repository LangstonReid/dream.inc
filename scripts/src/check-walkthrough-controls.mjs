import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const require=createRequire(new URL('../../src/server/package.json',import.meta.url));
const {chromium}=require('playwright'),sharp=require('sharp');
const out='generated-artifacts/demo-walkthrough',origin=process.env.DEMO_TEST_ORIGIN??'http://127.0.0.1:80';
await mkdir(out,{recursive:true});
const image=await sharp('artifacts/dream/src/components/demo/guide-cursor.png').ensureAlpha().raw().toBuffer({resolveWithObject:true});
assert.equal(image.data[3],0,'Cursor exterior must be transparent');
let white=0,black=0;
for(let i=0;i<image.data.length;i+=4)if(image.data[i+3]>240){
  if(image.data[i]>240&&image.data[i+1]>240&&image.data[i+2]>240)white++;
  if(image.data[i]<40&&image.data[i+1]<40&&image.data[i+2]<40)black++;
  assert(Math.max(...image.data.subarray(i,i+3))-Math.min(...image.data.subarray(i,i+3))<20,'Old blue cursor pixels must be gone');
}
assert(white>1000&&black>1000,'Keep white fill inside the black arrow');
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const checks=[],errors=[],blocked=[];
const ctx=await browser.newContext({viewport:{width:1512,height:789},reducedMotion:'reduce'});
ctx.setDefaultTimeout(18000);
await ctx.route('**/*',route=>{
  const r=route.request(),u=new URL(r.url());
  if(!['GET','HEAD'].includes(r.method())||/supabase\.|resend\./.test(u.hostname)||u.pathname.startsWith('/api/')){
    blocked.push(`${r.method()} ${u.pathname}`);return route.abort();
  }
  return route.continue();
});
const p=await ctx.newPage();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const key=()=>p.getByTestId('guide-pointer-layer').evaluate(el=>`${el.dataset.stepId}/${el.dataset.beatId}/${el.dataset.outcome}`);
const settled=()=>p.waitForFunction(()=>{const l=document.querySelector('[data-testid="guide-pointer-layer"]');return l?.dataset.bindingReady==='true'&&l.dataset.phase==='settled';});
const changed=old=>p.waitForFunction(old=>{const l=document.querySelector('[data-testid="guide-pointer-layer"]');return l&&`${l.dataset.stepId}/${l.dataset.beatId}/${l.dataset.outcome}`!==old;},old);
const check=(name,ok)=>{assert(ok,name);checks.push(name);console.log(`PASS ${name}`);};
async function trace(){
  await p.evaluate(()=>{
    window.__walkFrames=[];window.__walkTrace=true;
    const sample=()=>{
      const l=document.querySelector('[data-testid="guide-pointer-layer"]'),c=document.querySelector('[data-testid="guide-cursor"]');
      if(l&&c){
        const r=c.getBoundingClientRect();
        const w=document.querySelector('[data-testid="guide-widget"]'),b=w?.getBoundingClientRect();
        window.__walkFrames.push({phase:l.dataset.phase,x:r.x,y:r.y,t:performance.now(),cardX:b?.x,cardY:b?.y,
          cardOpacity:w?Number(getComputedStyle(w).opacity):0,
          opacity:Number(getComputedStyle(c).opacity),title:document.querySelector('[data-testid="guide-pointer-title"]')?.textContent});
      }
      if(window.__walkTrace)requestAnimationFrame(sample);
    };requestAnimationFrame(sample);
  });
}
try{
  await p.goto(`${origin}/demo/coliving`);await p.getByTestId('button-welcome-attendee').click();await settled();
  const first=await key();
  await p.keyboard.press('ArrowRight');await changed(first);await settled();
  check('Arrow Right advances a beat',await key()!==first);
  check('Reduced motion keeps the visual marker',await p.getByTestId('guide-mark').count()>0);
  check('Reduced motion uses no cursor bobbing',await p.locator('.wt-bob').count()===0);
  await p.keyboard.press('ArrowLeft');await settled();check('Arrow Left goes back',await key()===first);
  check('Card contains only close and Next',await p.getByTestId('guide-widget').getByRole('button').count()===2);
  check('Removed controls stay absent',await p.locator('.wt-chapters,.wt-fits,.wt-play,.wt-related').count()===0);
  await p.locator('[data-tour="guide-invite"]').click();
  await p.waitForFunction(()=>document.querySelector('[data-testid="guide-widget"]')?.getAttribute('data-hidden')==='true');
  await p.waitForFunction(()=>Number(getComputedStyle(document.querySelector('[data-testid="guide-cursor"]')).opacity)<.01);
  check('Independent clicks tuck away card and cursor',await p.getByTestId('guide-cursor').evaluate(el=>Number(getComputedStyle(el).opacity)<.01));
  await p.getByTestId('button-role-toggle').click();
  check('Show me offers Resume',await p.getByTestId('button-resume-guide').isVisible());
  await p.getByTestId('button-resume-guide').click();await settled();
  check('Resume restores the current beat',await key()===first);
  await p.keyboard.press('Escape');check('Escape exits the guide',await p.getByTestId('guide-widget').count()===0);
  await p.getByTestId('button-role-toggle').click();await p.getByTestId('show-me-wants').click();await settled();
  check('Show me answer has Done and no follow-ups',await p.getByTestId('guide-pointer-next').textContent()==='Done'&&await p.locator('.wt-related').count()===0);
  await p.getByTestId('guide-pointer-next').click();
  check('Done dismisses the answer',await p.getByTestId('guide-widget').count()===0);
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.getByTestId('button-role-toggle').click();await p.getByTestId('button-start-tour').click();await settled();
  check('Starting a tour closes Show me',await p.getByTestId('show-me-panel').count()===0);
  const oldTitle=await p.getByTestId('guide-pointer-title').textContent();
  await trace();await p.keyboard.press('ArrowRight');await changed(first);await settled();
  const frames=await p.evaluate(()=>{window.__walkTrace=false;return window.__walkFrames;});
  const moving=frames.filter(f=>f.phase==='travelling');
  check('The normal glide lasts about 1100 milliseconds',moving.length>5&&moving.at(-1).t-moving[0].t>=950);
  check('Widget text stays unchanged during the glide',moving.every(f=>f.title===oldTitle));
  const swapped=frames.find(f=>f.title!==oldTitle);
  check('New text waits about 300 milliseconds after arrival',swapped&&swapped.t-moving.at(-1).t>=270);
  check('Card also moves along the journey',new Set(moving.map(f=>`${Math.round(f.cardX)},${Math.round(f.cardY)}`)).size>5);
  const dragging=frames.filter(f=>f.phase==='dragging');
  check('The visual drag has intermediate cursor positions',dragging.length>8);
  check('Card stays still during the drag and return',Math.max(...dragging.map(f=>f.cardX))-Math.min(...dragging.map(f=>f.cardX))<1&&Math.max(...dragging.map(f=>f.cardY))-Math.min(...dragging.map(f=>f.cardY))<1);
  check('The marker never creates a native selection',await p.evaluate(()=>getSelection().toString()===''));
  check('Marker phrase appears in the widget',await p.getByTestId('guide-pointer-phrase').count()===1);
  await p.screenshot({path:`${out}/outline-cursor-desktop.png`});
  const before=p.url(),oldKey=await key();
  await p.getByTestId('guide-pointer-next').click();await changed(oldKey);await settled();
  check('The real invitation control opens the next stop',p.url()!==before&&await p.getByTestId('guide-pointer-layer').getAttribute('data-nav')==='click');
  check('No origin flash during motion',frames.every(f=>f.opacity<.05||f.x>20||f.y>20));
  await p.keyboard.press('Escape');
  check('No production, email or mutation requests',blocked.length===0);
  check('No browser errors',errors.length===0);
  await writeFile(`${out}/controls.json`,JSON.stringify({checks,errors,blocked,frames},null,2));
}finally{
  await writeFile(`${out}/controls-latest.json`,JSON.stringify({checks,errors,blocked,frames:await p.evaluate(()=>window.__walkFrames??[]).catch(()=>[])},null,2));
  await browser.close();
}
