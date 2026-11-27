// The public walkthroughs use only isolated browser fixtures. Never allow a live mutation.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../../src/server/package.json',import.meta.url))('playwright');
const origin=process.env.DEMO_TEST_ORIGIN??'http://127.0.0.1:80';
const out='generated-artifacts/demo-walkthrough';
const focusGap=process.env.DEMO_WALK_FOCUS==='gap';
const replay=process.env.DEMO_WALK_REPLAY==='1';
const reportName=focusGap?'gap-report':replay?'replay-report':'report';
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
    const target=document.querySelector('[data-guide-cursor-target="true"]');
    const overlap=(a,b)=>!a||!b?0:Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
    const w=box(widget),c=box(cursor),r=box(ring);
    const img=cursor?.querySelector('img');
    const image=box(img),targetBox=box(target);
    const body=image?{x:image.x+3,y:image.y+6,w:image.w-6,h:image.h-6}:null;
    const textRects=[];
    const textScope=target?.closest('[data-tour="guide-supply-demand"]')??target;
    const textBox=box(textScope);
    if(textScope){
      const walker=document.createTreeWalker(textScope,NodeFilter.SHOW_TEXT);
      while(walker.nextNode()){
        if(!walker.currentNode.textContent.trim()||walker.currentNode.parentElement.closest('.sr-only,[hidden],[aria-hidden="true"]'))continue;
        const range=document.createRange();range.selectNodeContents(walker.currentNode);
        // Font ranges include unpainted ascender/descender leading beyond their CSS line boxes.
        for(const rr of range.getClientRects()){
          const x=Math.max(rr.x,textBox.x),y=Math.max(rr.y,textBox.y);
          const right=Math.min(rr.right,textBox.x+textBox.w),bottom=Math.min(rr.bottom,textBox.y+textBox.h);
          if(right>x&&bottom>y)textRects.push({x,y,w:right-x,h:bottom-y});
        }
      }
    }
    const chapters=[...document.querySelectorAll('[data-testid="guide-chapters"] li')].map(box);
    return{phase:layer?.dataset.phase,step:layer?.dataset.stepId,beat:layer?.dataset.beatId,
      action:layer?.dataset.action,title:document.querySelector('[data-testid="guide-pointer-title"]')?.textContent,
      body:document.querySelector('[data-testid="guide-pointer-body"]')?.textContent,
      fits:document.querySelector('[data-testid="guide-fits"]')?.textContent,
      widget:w,cursor:c,ring:r,dock:widget?.dataset.dock,target:targetBox,
      tip:image?{x:image.x+1.5,y:image.y+1}:null,
      targetButton:target?.matches('button,[role="button"],a'),
      targetLabel:target?.closest('li[aria-label]')?.getAttribute('aria-label'),
      targetText:target?.textContent,
      bodyTextOverlap:textRects.reduce((n,t)=>n+overlap(body,t),0),
      chaptersOneLine:chapters.every(c=>Math.abs(c.y-chapters[0].y)<1),
      chapterOverflow:(document.querySelector('[data-testid="guide-chapters"]')?.scrollWidth??0)>(document.querySelector('[data-testid="guide-chapters"]')?.clientWidth??0)+1,
      showMeOpen:!!document.querySelector('[data-testid="show-me-panel"]'),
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
  assert(!s.showMeOpen,`${label}: Show me panel stayed open`);
  assert(s.chaptersOneLine&&!s.chapterOverflow,`${label}: chapter labels wrapped or overflowed`);
  assert(!/\u2014|\b(?:AI|algorithm|model|generated)\b/i.test(`${s.title} ${s.body} ${s.fits}`),`${label}: prohibited copy`);
  if(s.width<768){assert.equal(s.cursor,null,`${label}: mobile cursor`);assert.equal(s.dock,'sheet');}
  else{assert(s.cursor&&s.imageReady,`${label}: supplied cursor image not loaded`);assert(Math.abs(s.cursor.w-34)<1);}
   if(s.cursor){
     assert(s.tip.x>=s.ring.x-1&&s.tip.x<=s.ring.x+s.ring.w+1&&s.tip.y>=s.ring.y-1&&s.tip.y<=s.ring.y+s.ring.h+1,`${label}: cursor tip is outside its highlighted section`);
     assert(s.target,`${label}: no real bound target`);
     assert(s.tip.y>=s.target.y+s.target.h-5&&s.tip.y<=s.target.y+s.target.h+1,`${label}: cursor is not below the label`);
     const left=s.target.x+Math.min(2,s.target.w/2);
     const expected=s.targetButton?Math.max(left,Math.min(s.target.x+s.target.w-Math.min(2,s.target.w/2),s.width-34-8)):left;
     assert(Math.abs(s.tip.x-expected)<1.5,`${label}: wrong cursor corner`);
     assert(s.bodyTextOverlap<=1,`${label}: cursor body covers target text`);
   }
   if(s.step==='gap'||s.step==='q-needs'){
     const topic=s.beat==='wanted'?'Career introductions':'Language exchange';
     const expectedTopic=s.step==='q-needs'?'Career introductions':topic;
     assert(s.targetLabel?.startsWith(expectedTopic+':'),`${label}: wrong chart row for ${s.beat}`);
     if(expectedTopic==='Career introductions')assert(s.targetLabel.includes('8 wanted, 1 offered'),`${label}: career gap numbers`);
   }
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
async function replaySnapshot(p,s,pack){
  return p.evaluate(({s,pack})=>{
    const key=pack.endsWith('coliving')?'dream-showcase-state-coliving-v3':'dream-showcase-state-v1';
    const state=JSON.parse(localStorage.getItem(key)??'{}');
    return {
      step:s.step,beat:s.beat,action:s.action,title:s.title,body:s.body,fits:s.fits,targetText:s.targetText,
      matchStatus:state.matchStatus??{},consents:state.demoConsents??{},
      saved:state.saved,passed:state.passed,readThreads:state.readThreads,
      sent:state.sent,threads:(state.extraThreads??[]).map(t=>({id:t.id,matchId:t.matchId,personId:t.personId})),
      // A real fictional edit records the current time, not a fixed seed timestamp.
      profiles:Object.values(state.attendee?.accounts??{}).flatMap(a=>a.memberships.map(m=>{
        const {updatedAt,...profile}=m.profile;return profile;
      })),
      eventPatches:state.eventPatches??{},
    };
  },{s,pack});
}
try{
  for(const viewport of sizes)for(const pack of packs)for(const role of roles){
    const ctx=await browser.newContext({viewport,reducedMotion:process.env.DEMO_WALK_MOTION??'no-preference'});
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
    if(focusGap){
      assert(pack.endsWith('coliving')&&role==='organizer','Gap focus requires the coliving organizer filter');
      await p.evaluate(async index=>(await import('/src/components/demo/demo-config.ts')).setTour(t=>({...t,step:index})),model.steps.findIndex(s=>s.id==='gap'));
      await p.waitForFunction(()=>document.querySelector('[data-testid="guide-pointer-layer"]')?.dataset.stepId==='gap');
      for(const beat of ['wanted','offered']){
        const s=await verify(p,`${label} focused ${beat}`);
        assert.equal(s.beat,beat);
        await p.screenshot({path:`${out}/coliving-${role}-${viewport.width}-gap-${beat}.png`});
        if(beat==='wanted')await advance(p,`${s.step}/${s.beat}`);
      }
      await p.keyboard.press('Escape');
      await p.getByTestId('button-role-toggle').click();
      await p.getByTestId('show-me-needs').click();
      await verify(p,`${label} focused answer needs`);
      await ctx.close();
      await writeFile(`${out}/${reportName}.json`,JSON.stringify({results,errors,forbidden,failures},null,2));
      continue;
    }
    if(pack.endsWith('coliving')&&role==='attendee'){
      const beyond=model.steps.findIndex(s=>s.id==='beyond'),recap=model.steps.findIndex(s=>s.id==='together');
      assert(beyond>=0&&beyond<recap,`${label}: wider community must come before recap`);
      assert(model.steps[beyond].beats.some(b=>b.id==='house'&&b.body.includes('Cedar House')));
      assert(model.steps[beyond].beats.some(b=>b.id==='alumni'&&b.body.includes('Paris')));
    }
    const firstRun=[];
    for(let run=0;run<(replay?2:1);run++){
    if(run){
      // Deliberately keep this page, context, storage and all first-run mutations.
      await p.getByTestId('button-role-toggle').click();
      await p.getByTestId('button-start-tour').click();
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
      if(replay){
        const current=await replaySnapshot(p,s,pack);
        if(!run)firstRun.push(current);
        else assert.deepEqual(current,firstRun[reached.size],`${label}: replay changed ${key}`);
      }
      if(pack.endsWith('coliving')&&s.step==='suggestions'&&s.beat==='score'){
        assert.equal(await p.locator('[data-tour="waiting-suggestion-accept"]').count(),2,`${label}: Willow must start with two waiting suggestions`);
      }
      if(pack.endsWith('coliving')&&s.step==='yes'&&s.beat==='say'){
        assert(await p.locator('[data-tour="guide-intro-yes"]').isVisible(),`${label}: Owen must still be waiting for Maya`);
      }
       if(pack.endsWith('coliving')&&s.step==='beyond'){
         assert(s.targetText?.includes(s.beat==='house'?'Cedar House':'Paris'),`${label}: wider-community person is not actually displayed`);
       }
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
    }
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
    await writeFile(`${out}/${reportName}.json`,JSON.stringify({results,errors,forbidden,failures},null,2));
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
