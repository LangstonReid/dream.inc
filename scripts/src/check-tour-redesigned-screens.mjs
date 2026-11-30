// Focused evidence for the two redesigned screens, responsive re-placement and reduced motion.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../../src/server/package.json',import.meta.url))('playwright');
const out='generated-artifacts/tour-redesigned-screens',origin='http://127.0.0.1:80';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const results=[],errors=[],blocked=[];
async function ready(page){
  await page.waitForFunction(()=>{
    const layer=document.querySelector('[data-testid="guide-pointer-layer"]');
    return layer?.dataset.bindingReady==='true'&&layer.dataset.phase==='settled'
      &&layer.dataset.mobile===(innerWidth<768?'true':'false')
      &&!document.querySelector('[data-testid="guide-pointer-next"]')?.disabled;
  },null,{timeout:20000});
  await page.waitForTimeout(120);
}
async function ask(page,id){
  await page.getByTestId('button-role-toggle').click();
  await page.getByTestId(`show-me-${id}`).click();
  await ready(page);
}
async function clearComposer(page,pill=false){
  const boxes=await page.evaluate(pill=>{
    const box=s=>{const r=document.querySelector(s)?.getBoundingClientRect();return r?{left:r.left,top:r.top,right:r.right,bottom:r.bottom}:null;};
    return{widget:box(pill?'[data-testid="button-role-toggle"]':'[data-testid="guide-widget"]'),composer:box('[data-tour="messages-composer"]'),list:box('[data-tour="messages-list"]')};
  },pill);
  assert(boxes.widget&&boxes.composer);
  const w=boxes.widget,c=boxes.composer;
  assert(Math.min(w.right,c.right)<=Math.max(w.left,c.left)||Math.min(w.bottom,c.bottom)<=Math.max(w.top,c.top),'guide covers composer');
  if(page.viewportSize().width>=1024&&!pill)assert(w.left>=boxes.list.left&&w.right<=boxes.list.right,'caption must stay over the dimmed list');
}
try{
  for(const pack of ['/demo','/demo/coliving'])for(const reducedMotion of ['no-preference','reduce']){
    const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion});
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(!['GET','HEAD'].includes(req.method())||url.pathname.startsWith('/api/')||/supabase\.|resend\./.test(url.hostname)){blocked.push(req.method()+' '+url.pathname);return route.abort();}
      return route.continue();
    });
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin+pack+'/matches');
    await page.getByTestId('button-welcome-attendee').click();
    await ready(page);
    await page.keyboard.press('Escape');
    await ask(page,pack==='/demo'?'conversation':'chat');
    await clearComposer(page);
    const selected=page.locator('.mi-row[aria-current="true"]');
    assert((await selected.getAttribute('aria-label')).startsWith(pack==='/demo'?'Jonah Feld':'Amara Okafor'));
    await page.waitForTimeout(2200);
    assert.equal(await selected.getAttribute('data-unread'),'true');
    const name=pack==='/demo'?'default':'coliving',motion=reducedMotion==='reduce'?'reduced':'motion';
    await page.screenshot({path:`${out}/${name}-${motion}-messages-390.png`});
    await page.setViewportSize({width:1440,height:900});
    await ready(page);
    await clearComposer(page);
    await page.screenshot({path:`${out}/${name}-${motion}-messages-1440.png`});
    await page.setViewportSize({width:390,height:844});
    await ready(page);
    await clearComposer(page);
    await page.getByTestId('guide-pointer-next').click();
    await page.getByTestId('button-role-toggle').waitFor({state:'visible'});
    await clearComposer(page,true);
    await page.goto(origin+pack+'/org/events/e1?tab=analytics');
    await ask(page,pack==='/demo'?'week':'attention');
    assert.equal(await page.locator('[data-guide-cursor-target="true"]').getAttribute('data-tour'),'week-attention');
    const row=await page.locator('[data-tour="week-attention"] .wp-row').first().boundingBox();
    const card=await page.getByTestId('guide-widget').boundingBox();
    assert(row&&card&&row.y>=130&&row.y+row.height<=card.y,'first attention row must clear the sheet');
    await page.screenshot({path:`${out}/${name}-${motion}-attention-390.png`});
    await page.getByTestId('guide-pointer-next').click();
    results.push({pack,reducedMotion,messages:true,unread:true,resize:true,pillClear:true,attention:true});
    console.log('PASS',pack,reducedMotion);
    await context.close();
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(blocked,[]);
}finally{
  await writeFile(out+'/report.json',JSON.stringify({results,errors,blocked},null,2));
  await browser.close();
}
