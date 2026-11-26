// The public walkthroughs use only isolated browser fixtures. Never allow a live mutation.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../../src/server/package.json',import.meta.url))('playwright');
const origin=process.env.DEMO_TEST_ORIGIN??'http://127.0.0.1:80';
const out='generated-artifacts/demo-walkthrough';
await mkdir(out,{recursive:true});
const sizes=[{width:1512,height:789},{width:1280,height:720},{width:375,height:812}]
  .filter(v=>!process.env.DEMO_WALK_WIDTH||v.width===Number(process.env.DEMO_WALK_WIDTH));
const packs=['/demo/coliving','/demo'].filter(p=>!process.env.DEMO_WALK_PACK||p===process.env.DEMO_WALK_PACK);
const roles=['attendee','organizer'].filter(r=>!process.env.DEMO_WALK_ROLE||r===process.env.DEMO_WALK_ROLE);
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const errors=[],forbidden=[],results=[],failures=[];
const words=s=>s.trim().split(/\s+/).filter(Boolean).length;
async function snapshot(p){
  return p.evaluate(()=>{
    const box=e=>{if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};};
    const layer=document.querySelector('[data-testid="guide-pointer-layer"]');
    const widget=document.querySelector('[data-testid="guide-widget"]');
    const cursor=document.querySelector('[data-testid="guide-cursor"]');
    const ring=document.querySelector('[data-testid="guide-section-ring"]');
    const overlap=(a,b)=>!a||!b?0:Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
    const w=box(widget),c=box(cursor),r=box(ring);
    const img=cursor?.querySelector('img');
    return{phase:layer?.dataset.phase,step:layer?.dataset.stepId,beat:layer?.dataset.beatId,
      action:layer?.dataset.action,title:document.querySelector('[data-testid="guide-pointer-title"]')?.textContent,
      body:document.querySelector('[data-testid="guide-pointer-body"]')?.textContent,
      fits:document.querySelector('[data-testid="guide-fits"]')?.textContent,
      widget:w,cursor:c,ring:r,dock:widget?.dataset.dock,
      ringOverlap:overlap(w,r),cursorOverlap:overlap(w,c),width:innerWidth,height:innerHeight,
      imageReady:!!img?.complete&&img.naturalWidth>0,
      pointerEvents:layer?getComputedStyle(layer).pointerEvents:null,
      overflow:document.documentElement.scrollWidth>innerWidth+1,
      oldBubble:!!document.querySelector('[data-testid="guide-pointer-bubble"]'),
      chapterCount:document.querySelectorAll('[data-testid="guide-chapters"] li').length};
  });
}
async function settled(p){
  await p.waitForFunction(()=>{
    const layer=document.querySelector('[data-testid="guide-pointer-layer"]');
    return document.querySelector('[data-testid="guide-closing-card"]')||
      document.querySelector('[data-testid="guide-story-card"]')||
      ['settled','missing','detached'].includes(layer?.dataset.phase);
  },{timeout:18000});
  await p.waitForTimeout(100);
}
async function verify(p,label){
  await settled(p);
  const s=await snapshot(p);
  assert.equal(s.phase,'settled',`${label}: ${s.phase}, ${s.title}`);
  assert(s.widget&&s.ring,`${label}: widget and section ring must both exist`);
  assert(!s.oldBubble,`${label}: obsolete attached bubble`);
  assert.equal(s.pointerEvents,'none',`${label}: own cursor must remain usable`);
  assert(!s.overflow,`${label}: horizontal overflow`);
  assert(s.widget.x>=-1&&s.widget.y>=-1&&s.widget.x+s.widget.w<=s.width+1&&s.widget.y+s.widget.h<=s.height+1,`${label}: widget outside viewport`);
  assert(s.ringOverlap<=1,`${label}: widget overlaps section by ${s.ringOverlap.toFixed(0)} square pixels`);
  assert(s.cursorOverlap<=1,`${label}: widget covers cursor`);
  assert(words(s.body)<=30,`${label}: body has ${words(s.body)} words`);
  assert(s.fits?.startsWith('Where this fits:'),`${label}: missing platform context`);
  assert(!/\u2014|\b(?:AI|algorithm|model|generated)\b/i.test(`${s.title} ${s.body} ${s.fits}`),`${label}: prohibited copy`);
  if(s.width<768){assert.equal(s.cursor,null,`${label}: mobile cursor`);assert.equal(s.dock,'sheet');}
  else{assert(s.cursor&&s.imageReady,`${label}: supplied cursor image not loaded`);assert(Math.abs(s.cursor.w-34)<1);}
  if(s.cursor)assert(s.cursor.x+1.5>=s.ring.x-1&&s.cursor.x+1.5<=s.ring.x+s.ring.w+1&&s.cursor.y+1>=s.ring.y-1&&s.cursor.y+1<=s.ring.y+s.ring.h+1,`${label}: cursor tip is outside its highlighted section`);
  assert(await p.getByTestId('guide-pointer-next').isEnabled(),`${label}: Next disabled`);
  results.push({label,...s});
  console.log(`PASS ${label}: ${s.step}/${s.beat}, ${s.dock}`);
  return s;
}
async function verifyOrCollect(p,label){
  try{return await verify(p,label);}
  catch(e){
    if(!process.env.DEMO_WALK_DIAGNOSE)throw e;
    failures.push(`${label}: ${String(e)}`);
    console.error(`FAIL ${label}: ${String(e)}`);
    await p.screenshot({path:`${out}/issue-${failures.length}.png`});
    return snapshot(p);
  }
}
async function advance(p,key){
  await p.getByTestId('guide-pointer-next').click();
  await p.waitForFunction(previous=>{
    const l=document.querySelector('[data-testid="guide-pointer-layer"]');
    return document.querySelector('[data-testid="guide-story-card"]')||
      document.querySelector('[data-testid="guide-closing-card"]')||
      (l&&`${l.dataset.stepId}/${l.dataset.beatId}`!==previous);
  },key,{timeout:15000});
}
try{
  for(const viewport of sizes)for(const pack of packs)for(const role of roles){
    const ctx=await browser.newContext({viewport,reducedMotion:'reduce'});
    ctx.setDefaultTimeout(15000);
    await ctx.route('**/*',route=>{
      const req=route.request(),u=new URL(req.url());
      if(!['GET','HEAD'].includes(req.method())||/supabase\.|resend\./.test(u.hostname)||u.pathname.startsWith('/api/')){
        forbidden.push(`${req.method()} ${u.pathname}`);return route.abort();
      }
      return route.continue();
    });
    await ctx.addInitScript(()=>{
      window.__walkTyped=[];
      document.addEventListener('input',e=>{if(e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLInputElement)window.__walkTyped.push(e.target.value);},true);
    });
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    const label=`${pack} ${role} ${viewport.width}x${viewport.height}`;
    await p.goto(`${origin}${pack}/org/events/e3?tab=people`);
    await p.getByTestId(`button-welcome-${role}`).click();
    const model=await p.evaluate(async({role,coliving})=>{
      const {walkthroughFor}=await import('/src/components/demo/walkthrough-data.ts');
      return walkthroughFor(role,{eventId:'e1'},coliving);
    },{role,coliving:pack.endsWith('coliving')});
    for(const step of model.steps)for(const b of step.beats){
      assert(words(b.body)<=30,`${label}: ${step.id}/${b.id} copy exceeds30 words`);
    }
    const reached=new Set();
    let storySeen=false,closed=false;
    for(let turn=0;turn<75;turn++){
      await settled(p);
      if(await p.getByTestId('guide-story-card').count()){
        assert.equal(await p.getByTestId('guide-story-card').locator('li').count(),5,`${label}: five-line loop`);
        storySeen=true;
        await p.getByTestId('guide-story-card').getByRole('button',{name:/Next|Continue/i}).click();
        continue;
      }
      if(await p.getByTestId('guide-closing-card').count()){
        assert(storySeen,`${label}: closing before the five-line loop`);
        assert(await p.getByTestId('guide-closing-card').getByText('hello@dream.inc',{exact:true}).isVisible());
        assert(await p.getByTestId(`button-copy-demo-link-${role}`).isVisible());
        await p.getByTestId('button-tour-finish').click();closed=true;break;
      }
      const s=await verifyOrCollect(p,label);
      assert.equal(s.chapterCount,5,`${label}: chapter row`);
      assert(!/\/(?:events\/e3|onboard\?e=e3)/.test(p.url()),`${label}: tour did not start in first community`);
      const key=`${s.step}/${s.beat}`;
      assert(!reached.has(key),`${label}: repeated beat ${key}`);reached.add(key);
      if(['invite','reason','gap','suggestions'].includes(s.step))await p.screenshot({path:`${out}/${pack.endsWith('coliving')?'coliving':'default'}-${role}-${viewport.width}-${s.step}-${s.beat}.png`});
      const beforeRow=pack.endsWith('coliving')&&s.step==='suggestions'&&s.beat==='accept'
        ?await p.locator('[data-tour="guide-match-row"]').first().getAttribute('data-guide-match-id'):null;
      await advance(p,key);
      if(s.action==='type'){
        const expected=model.steps.find(x=>x.id===s.step)?.beats.find(x=>x.id===s.beat)?.text;
        assert(expected&&await p.evaluate(text=>window.__walkTyped.includes(text),expected),`${label}: text did not reach the real field`);
      }
      if(beforeRow){
        assert.equal(await p.locator('[data-tour="guide-match-row"]').first().getAttribute('data-guide-match-id'),beforeRow,`${label}: accepted row moved`);
        assert(await p.locator(`[data-guide-match-id="${beforeRow}"] [data-tour="guide-accepted-result"]`).first().isVisible(),`${label}: accept did not update the real row`);
      }
      if(pack.endsWith('coliving')&&s.step==='yes'&&s.beat==='say')assert(await p.locator('[data-tour="guide-intro-outcome"]').getByText('Open conversation',{exact:true}).isVisible(),`${label}: consent did not unlock conversation`);
    }
    assert(closed,`${label}: tour did not reach its end`);
    assert.equal(reached.size,model.steps.reduce((n,s)=>n+s.beats.length,0),`${label}: skipped beats`);
    const questionIds=await p.evaluate(async({role,coliving})=>(await import('/src/components/demo/walkthrough-data.ts')).walkQuestions(role,{eventId:'e1'},coliving).map(q=>q.id),{role,coliving:pack.endsWith('coliving')});
    assert(questionIds.length>0,`${label}: no shared-engine answers`);
    for(const id of questionIds){
      await p.getByTestId('button-role-toggle').click();
      await p.getByTestId(`show-me-${id}`).click();
      await verifyOrCollect(p,`${label} answer ${id}`);
      await p.keyboard.press('Escape');
    }
    assert((await p.locator('meta[name="robots"]').getAttribute('content')).includes('noindex'));
    assert.equal(await p.getByText('Super Admin',{exact:true}).count(),0);
    await ctx.close();
    await writeFile(`${out}/report.json`,JSON.stringify({results,errors,forbidden,failures},null,2));
  }
  assert.deepEqual(errors,[],'Browser console errors');
  assert.deepEqual(forbidden,[],'Production, email or mutation requests');
  assert.deepEqual(failures,[],'Walkthrough failures');
  console.log(`Passed ${results.length} walkthrough beats and answers; no console errors or production mutations.`);
}catch(e){
  for(const c of browser.contexts())for(const p of c.pages())await p.screenshot({path:`${out}/failure.png`}).catch(()=>{});
  await writeFile(`${out}/failure.json`,JSON.stringify({error:String(e),results,errors,forbidden},null,2));
  throw e;
}finally{await browser.close();}
