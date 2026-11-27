// The public walkthroughs use only isolated browser fixtures. Never allow a live mutation.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../../src/server/package.json',import.meta.url))('playwright');
const origin=process.env.DEMO_TEST_ORIGIN??'http://127.0.0.1:80';
const out='generated-artifacts/demo-walkthrough';
const replay=process.env.DEMO_WALK_REPLAY!=='0';
const reportName=process.env.DEMO_WALK_REPORT??(replay?'replay-report':'report');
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
    let headerBottom=document.querySelector('.demo-bar')?.getBoundingClientRect().bottom??0;
    document.querySelectorAll('.demo-shell header').forEach(el=>{
      const r=el.getBoundingClientRect(),s=getComputedStyle(el);
      if(r.height&&['fixed','sticky'].includes(s.position)&&r.top<=headerBottom+8)headerBottom=Math.max(headerBottom,r.bottom);
    });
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
    return{phase:layer?.dataset.phase,bindingReady:layer?.dataset.bindingReady,headerBottom,step:layer?.dataset.stepId,beat:layer?.dataset.beatId,
      action:layer?.dataset.action,outcome:layer?.dataset.outcome,nav:layer?.dataset.nav,highlight:layer?.dataset.highlight,
      phrase:document.querySelector('[data-testid="guide-pointer-phrase"]')?.textContent,
      markers:document.querySelectorAll('[data-testid="guide-mark"]').length,
      nativeSelection:getSelection()?.toString(),
      font:widget?getComputedStyle(widget.querySelector('h2')).fontFamily:null,
      weight:widget?getComputedStyle(widget.querySelector('h2')).fontWeight:null,
      badHeadings:[...document.querySelectorAll('.demo-shell main h1,.demo-shell main h2,.demo-shell main h3')].filter(h=>!getComputedStyle(h).fontFamily.includes('Newsreader')||getComputedStyle(h).fontWeight!=='400').map(h=>h.textContent),
      title:document.querySelector('[data-testid="guide-pointer-title"]')?.textContent,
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
      layer?.dataset.bindingReady==='true'&&['settled','missing','detached'].includes(layer?.dataset.phase);
  },null,{timeout:20000});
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
  assert(!s.target||s.target.y>=s.headerBottom-1,`${label}: target is hidden behind the fixed header`);
  assert(words(s.body)<=22,`${label}: body has ${words(s.body)} words`);
  assert(s.fits?.startsWith('Where this fits:'),`${label}: missing platform context`);
  assert(!s.showMeOpen,`${label}: Show me panel stayed open`);
  assert(s.font?.includes('Newsreader')&&s.weight==='400',`${label}: widget heading font`);
  assert.deepEqual(s.badHeadings,[],`${label}: page headings must match the landing heading`);
  assert(!s.nativeSelection,`${label}: visual marker must not select real text`);
  assert.notEqual(s.nav,'route-fallback',`${label}: navigation silently bypassed the real interface`);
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
  assert(await p.getByTestId('guide-pointer-next').isEnabled(),`${label}: Next disabled`);
  results.push({label,...s});
  console.log(`PASS ${label}: ${s.step}/${s.beat}, ${s.dock}`);
  return s;
}
async function verifyOrCollect(p,label){
  try{return await verify(p,label);}
  catch(e){
    if(!process.env.DEMO_WALK_DIAGNOSE)throw e;
    failures.push({label,error:String(e),snapshot:await snapshot(p)});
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
      (l&&`${l.dataset.stepId}/${l.dataset.beatId}/${l.dataset.outcome}`!==previous);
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
async function verifyMarker(p,beat,label){
  if(!beat?.highlight)return;
  const result=await p.evaluate(h=>{
    const row=document.querySelector('[data-guide-locked]')?.getAttribute('data-guide-match-id');
    const selector=h.target.replace(/\{row\}/g,row?CSS.escape(row):'__none__');
    const el=[...document.querySelectorAll(selector)].find(el=>el.getBoundingClientRect().width>1&&el.getBoundingClientRect().height>1);
    const source=(h.attr?el?.getAttribute(h.attr):el?.textContent)??'';
    const picked=h.pick?new RegExp(h.pick).exec(source):null;
    const expected=h.pick?(picked?.[1]??picked?.[0]??'').trim():h.phrase;
    return {
      text:el?.textContent??'',
      label:el?.getAttribute('aria-label')??'',
      source,expected,
      phrase:document.querySelector('[data-testid="guide-pointer-phrase"]')?.textContent,
      markers:document.querySelectorAll('[data-testid="guide-mark"]').length,
    };
  },beat.highlight);
  assert(result.markers>0,`${label}: page marker missing`);
  assert(result.expected,`${label}: marker must resolve to real page words`);
  assert.equal(result.phrase?.toLowerCase(),result.expected.toLowerCase(),`${label}: widget marker phrase`);
  if(label.includes('/demo/coliving')&&result.label.includes('Career introductions:')){
    assert(result.label.includes('8 wanted, 1 offered'),`${label}: career gap must be 8 and 1`);
  }else{
    assert(result.source.toLowerCase().includes(result.expected.toLowerCase()),`${label}: marker phrase must really appear on the page`);
  }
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
      window.__walkClicks=[];
      document.addEventListener('input',e=>{if(e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLInputElement)window.__walkTyped.push(e.target.value);},true);
      document.addEventListener('click',e=>{
        const el=e.target instanceof Element?e.target.closest('a,button,[role="tab"],[role="button"]'):null;
        if(el&&!el.closest('[data-guide-ui],.demo-scrim,.wt-scrim')){
          window.__walkClicks.push({tour:el.getAttribute('data-tour'),text:el.textContent,href:el.getAttribute('href'),path:location.pathname+location.search});
        }
      },true);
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
      assert(words(b.body)<=22,`${label}: ${step.id}/${b.id} copy exceeds22 words`);
    }
    const stops=model.steps.filter(s=>!s.kind||s.kind==='beats');
    assert.equal(stops.length,6,`${label}: exactly six content stops`);
    assert(stops.every(s=>s.beats.length<=2),`${label}: no more than two beats per stop`);
    assert(stops.every(s=>s.beats.filter(b=>b.highlight).length===1),`${label}: one visual highlight per stop`);
    if(pack.endsWith('coliving')&&role==='attendee'){
      const beyond=model.steps.findIndex(s=>s.id==='beyond'),recap=model.steps.findIndex(s=>s.id==='together');
      assert(beyond>=0&&beyond<recap,`${label}: wider community must come before recap`);
      assert(model.steps[beyond].beats.some(b=>b.body.includes('Cedar House')));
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
    const explanations=new Map();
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
      const baseKey=`${s.step}/${s.beat}`,key=`${baseKey}/${s.outcome}`;
      const b=model.steps.find(step=>step.id===s.step)?.beats.find(b=>b.id===s.beat);
      assert(b,`${label}: unknown beat ${baseKey}`);
      const copy=explanations.get(s.step)??new Set();copy.add(`${s.title}|${s.body}`);explanations.set(s.step,copy);
      assert(copy.size<=2,`${label}: more than two explanations at ${s.step}`);
      await verifyMarker(p,b,`${label} ${baseKey}`);
      if(replay){
        const current=await replaySnapshot(p,s,pack);
        if(!run)firstRun.push(current);
        else assert.deepEqual(current,firstRun[reached.size],`${label}: replay changed ${key}`);
      }
      if(pack.endsWith('coliving')&&role==='organizer'&&s.step==='matches'&&s.beat==='accept'&&s.outcome!=='true'){
        assert.equal(await p.locator('[data-tour="waiting-suggestion-accept"]').count(),2,`${label}: Willow must start with two waiting suggestions`);
      }
      if(pack.endsWith('coliving')&&role==='attendee'&&s.step==='matches'&&s.beat==='yes'&&s.outcome!=='true'){
        assert(await p.locator('[data-tour="guide-intro-yes"]').isVisible(),`${label}: Owen must still be waiting for Maya`);
      }
       if(pack.endsWith('coliving')&&s.step==='beyond'&&s.beat==='alumni'){
         assert(s.targetText?.includes('Paris'),`${label}: wider-community person is not actually displayed`);
       }
      assert(!reached.has(key),`${label}: repeated beat ${key}`);reached.add(key);
      if(!run&&['invite','matches','analytics','share'].includes(s.step))await p.screenshot({path:`${out}/${pack.endsWith('coliving')?'coliving':'default'}-${role}-${viewport.width}-${s.step}-${s.beat}.png`});
      const oldUrl=p.url(),oldClicks=await p.evaluate(()=>window.__walkClicks.length);
      await advance(p,key);
      if(p.url()!==oldUrl){
        const clickCount=await p.evaluate(()=>window.__walkClicks.length);
        assert(clickCount>oldClicks,`${label}: page change bypassed real navigation at ${baseKey}`);
      }
      if(s.action==='type'){
        const expected=model.steps.find(x=>x.id===s.step)?.beats.find(x=>x.id===s.beat)?.text;
        assert(expected&&await p.evaluate(text=>window.__walkTyped.includes(text),expected),`${label}: text did not reach the real field`);
      }
      if(pack.endsWith('coliving')&&s.action==='press'&&s.outcome!=='true'){
        const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('dream-showcase-state-coliving-v3')));
        if(role==='organizer')assert.equal(Object.values(saved.matchStatus).filter(v=>v==='accepted').length,1,`${label}: exactly one real fictional Accept`);
        else assert.equal(Object.values(saved.demoConsents??{}).filter(Boolean).length,1,`${label}: Maya must really say yes`);
      }
    }
    assert(closed,`${label}: tour did not reach its end`);
    assert.equal(new Set([...reached].map(k=>k.split('/').slice(0,2).join('/'))).size,model.steps.reduce((n,s)=>n+s.beats.length,0),`${label}: skipped beats`);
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
  const current=[];
  for(const c of browser.contexts())for(const p of c.pages())current.push(await snapshot(p).catch(()=>null));
  for(const c of browser.contexts())for(const p of c.pages())await p.screenshot({path:`${out}/failure.png`}).catch(()=>{});
  await writeFile(`${out}/${reportName}-failure.json`,JSON.stringify({error:String(e),current,results,errors,forbidden},null,2));
  throw e;
}finally{await browser.close();}
