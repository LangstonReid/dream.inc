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
const sizes=[{width:1440,height:900},{width:390,height:844},{width:1512,height:789},{width:1465,height:812},{width:1280,height:720},{width:375,height:812}]
  .filter(v=>(!process.env.DEMO_WALK_WIDTH||v.width===Number(process.env.DEMO_WALK_WIDTH))
    &&(!process.env.DEMO_WALK_WIDTHS||process.env.DEMO_WALK_WIDTHS.split(',').map(Number).includes(v.width)));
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
    const textScope=document.querySelector('.demo-shell');
    const textBox=box(textScope);
    let headerBottom=document.querySelector('.demo-bar')?.getBoundingClientRect().bottom??0;
    document.querySelectorAll('.demo-shell header').forEach(el=>{
      const r=el.getBoundingClientRect(),s=getComputedStyle(el);
      if(r.height&&['fixed','sticky'].includes(s.position)&&r.top<=headerBottom+8)headerBottom=Math.max(headerBottom,r.bottom);
    });
    if(textScope){
      const walker=document.createTreeWalker(textScope,NodeFilter.SHOW_TEXT);
      while(walker.nextNode()){
        if(!walker.currentNode.textContent.trim()||walker.currentNode.parentElement.closest('.cg-guide,.sr-only,[hidden],[aria-hidden="true"]'))continue;
        const range=document.createRange();range.selectNodeContents(walker.currentNode);
        // Font ranges include unpainted ascender/descender leading beyond their CSS line boxes.
        for(const rr of range.getClientRects()){
          const parent=walker.currentNode.parentElement.getBoundingClientRect();
          const x=Math.max(rr.x,parent.left),y=Math.max(rr.y,parent.top);
          const right=Math.min(rr.right,parent.right),bottom=Math.min(rr.bottom,parent.bottom);
          if(right>x&&bottom>y)textRects.push({x,y,w:right-x,h:bottom-y});
        }
      }
    }
    const chapters=[...document.querySelectorAll('[data-testid="guide-chapters"] li')].map(box);
    const scale=c?c.w/34:0;
    const tip=c?{x:c.x+1.5*scale,y:c.y+.2*scale}:null;
    const rotation=cursor?new DOMMatrix(getComputedStyle(cursor.querySelector('.wt-orient')).transform):null;
    const tail=tip&&rotation?{x:tip.x+23*scale*rotation.a+51*scale*rotation.c,y:tip.y+23*scale*rotation.b+51*scale*rotation.d}:null;
    const clipped=(a,b)=>({x:Math.max(a.x,b.x),y:Math.max(a.y,b.y),w:Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)),h:Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y))});
    const stableTarget=/^(messages-|week-)/.test(target?.dataset.tour??'');
    const visibleTarget=stableTarget&&innerWidth<768&&r&&targetBox?clipped(targetBox,r):targetBox;
    const pill=document.querySelector('[data-testid="button-role-toggle"]');
    const pillBox=pill&&getComputedStyle(pill).visibility!=='hidden'?box(pill):null;
    return{phase:layer?.dataset.phase,bindingReady:layer?.dataset.bindingReady,headerBottom,step:layer?.dataset.stepId,beat:layer?.dataset.beatId,
      action:layer?.dataset.action,outcome:layer?.dataset.outcome,nav:layer?.dataset.nav,highlight:layer?.dataset.highlight,
      phrase:document.querySelector('[data-testid="guide-pointer-phrase"]')?.textContent,
      cursorRest:layer?.dataset.cursorRest,
      imageNaturalWidth:img?.naturalWidth??0,imageSrc:img?.currentSrc??layer?.dataset.cursorSrc,
      markers:document.querySelectorAll('[data-testid="guide-mark"]').length,
      nativeSelection:getSelection()?.toString(),
      font:widget?getComputedStyle(widget.querySelector('h2')).fontFamily:null,
      weight:widget?getComputedStyle(widget.querySelector('h2')).fontWeight:null,
      badHeadings:[...document.querySelectorAll('.demo-shell main h1,.demo-shell main h2,.demo-shell main h3')].filter(h=>!getComputedStyle(h).fontFamily.includes('Newsreader')||getComputedStyle(h).fontWeight!=='400').map(h=>h.textContent),
      title:document.querySelector('[data-testid="guide-pointer-title"]')?.textContent,
      body:document.querySelector('[data-testid="guide-pointer-body"]')?.textContent,
      fits:document.querySelector('[data-testid="guide-fits"]')?.textContent,
      widget:w,cursor:c,ring:r,dock:widget?.dataset.dock,target:targetBox,
      tip,tail,cardCornerDistance:w&&tail?Math.min(...[w.x,w.x+w.w].flatMap(x=>[w.y,w.y+w.h].map(y=>Math.hypot(x-tail.x,y-tail.y)))):null,
      phraseOverlap:[...document.querySelectorAll('[data-testid="guide-mark"]')].reduce((n,el)=>n+overlap(w,box(el)),0),
      targetOverlap:overlap(w,visibleTarget),
      targetTour:target?.dataset.tour,
      protectedTextOverlap:r?textRects.reduce((n,t)=>n+overlap(w,clipped(t,r)),0):0,
      pillProtectedTextOverlap:r?textRects.reduce((n,t)=>n+overlap(pillBox,clipped(t,r)),0):0,
      cardButtons:widget?.querySelectorAll('button').length,
      roleLabel:widget?.querySelector('.wt-label')?.textContent,
      targetButton:target?.matches('button,[role="button"],a'),
      targetLabel:target?.closest('li[aria-label]')?.getAttribute('aria-label'),
      targetText:target?.textContent,
      targetContext:target?.closest('li')?.textContent,
      bodyTextOverlap:textRects.reduce((n,t)=>n+overlap(body,t),0),
      bodyControlOverlap:layer?.dataset.cursorRest==='clear'?[...document.querySelectorAll('.demo-shell button,.demo-shell a,.demo-shell input,.demo-shell textarea,.demo-shell select,.demo-shell [role="button"]')].reduce((n,el)=>n+overlap(body,box(el)),0):0,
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
  const probe=await p.evaluate(async()=>{
    const src=document.querySelector('[data-testid="guide-pointer-layer"]')?.dataset.cursorSrc;
    if(!src)return {width:0,src};
    if(window.__guideCursorImage?.getAttribute('src')!==src){
      window.__guideCursorImage=new Image();window.__guideCursorImage.src=src;
    }
    await window.__guideCursorImage.decode();
    return {width:window.__guideCursorImage.naturalWidth,src:window.__guideCursorImage.src};
  });
  assert(probe.width>0,`${label}: cursor asset must load on this route, including on mobile`);
  const s=await snapshot(p);
  s.assetNaturalWidth=probe.width;s.assetSrc=probe.src;
  assert.equal(s.phase,'settled',`${label}: ${s.phase}, ${s.title}`);
  assert(s.widget&&s.ring,`${label}: widget and section ring must both exist`);
  assert(!s.oldBubble,`${label}: obsolete attached bubble`);
  assert.equal(s.pointerEvents,'none',`${label}: own cursor must remain usable`);
  assert(!s.overflow,`${label}: horizontal overflow`);
  assert(s.widget.x>=-1&&s.widget.y>=-1&&s.widget.x+s.widget.w<=s.width+1&&s.widget.y+s.widget.h<=s.height+1,`${label}: widget outside viewport`);
  assert(s.protectedTextOverlap<=1,`${label}: card covers text inside the section`);
  assert(s.targetOverlap<=1,`${label}: card overlaps its target`);
  assert(s.phraseOverlap<=1,`${label}: card overlaps the highlighted phrase`);
  assert(s.cursorOverlap<=1,`${label}: widget covers cursor`);
  assert(!s.target||s.target.y>=s.headerBottom-1,`${label}: target is hidden behind the fixed header`);
  assert(words(s.body)<=35,`${label}: body has ${words(s.body)} words`);
  assert(words(s.title)<=6,`${label}: title exceeds six words`);
  assert(!s.fits&&s.chapterCount===0&&s.cardButtons===2,`${label}: card has extra parts`);
  assert(s.roleLabel&&!/tour|Show me/.test(s.roleLabel),`${label}: card must name its role`);
  assert(!s.showMeOpen,`${label}: Show me panel stayed open`);
  assert(s.font?.includes('Newsreader')&&s.weight==='400',`${label}: widget heading font`);
  assert.deepEqual(s.badHeadings,[],`${label}: page headings must match the landing heading`);
  assert(!s.nativeSelection,`${label}: visual marker must not select real text`);
  if(s.step==='week'&&s.beat==='attention'){
    assert.equal(s.targetTour,'week-attention',`${label}: ring must use the stable attention container`);
    assert.equal(s.body,'Everyone here is still waiting. Tap Find a match to pair someone new, or Send reminder when an introduction is waiting on a reply.');
    assert.equal(await p.locator('[data-guide-mark-target="true"]').textContent(),await p.locator('[data-tour="week-attention"] .wp-chip').first().textContent());
  }
  if(s.step==='week'&&s.beat==='page'){
    assert.equal(s.targetTour,'week-panel');
    assert.equal(await p.locator('[data-guide-mark-target="true"]').textContent(),'A short list for this week');
  }
  if(s.step==='conversation'||s.step==='q-chat'){
    assert.equal(s.targetTour,'messages-thread',`${label}: use the persistent loaded thread container`);
    assert.equal(await p.locator('[data-tour="messages-thread"]').getAttribute('aria-busy'),'false');
    const privacy=await p.locator('[data-tour="messages-privacy"]').textContent();
    assert(privacy.includes(`Only you and ${label.startsWith('/demo/coliving')?'Amara':'Jonah'} can read this.`));
    if(s.step==='conversation'&&s.beat==='page'){
      await p.waitForTimeout(2200);
      const row=p.locator('.mi-row[aria-current="true"]');
      assert.equal(await row.getAttribute('data-unread'),'true',`${label}: guidance must not mark the default conversation read`);
      assert.equal(await p.evaluate(()=>window.__walkClicks.filter(c=>c.row).length),0,`${label}: Messages must open without clicking a conversation row`);
    }
    const safe=await p.evaluate(()=>{
      const w=document.querySelector('[data-testid="guide-widget"]').getBoundingClientRect();
      const c=document.querySelector('[data-tour="messages-composer"]').getBoundingClientRect();
      const l=document.querySelector('[data-tour="messages-list"]').getBoundingClientRect();
      return{overlap:Math.max(0,Math.min(w.right,c.right)-Math.max(w.left,c.left))*Math.max(0,Math.min(w.bottom,c.bottom)-Math.max(w.top,c.top)),listSide:innerWidth<1024||w.left>=l.left&&w.right<=l.right};
    });
    assert(safe.overlap<=1,`${label}: card covers the composer`);
    assert(safe.listSide,`${label}: desktop Messages card must stay on the dimmed list side`);
  }
  if((s.step==='week'||s.step==='q-attention')&&s.width<768){
    const row=p.locator('[data-tour="week-attention"] .wp-row').first();
    const r=await row.boundingBox(),w=s.widget;
    assert(r&&r.y>=s.headerBottom&&r.y+r.height<=w.y,`${label}: first attention row must be visible above the sheet`);
  }
  assert.notEqual(s.nav,'route-fallback',`${label}: navigation silently bypassed the real interface`);
  assert(s.chaptersOneLine&&!s.chapterOverflow,`${label}: chapter labels wrapped or overflowed`);
  assert(!/\u2014|\b(?:AI|algorithm|model|generated)\b/i.test(`${s.title} ${s.body} ${s.fits}`),`${label}: prohibited copy`);
  if(s.width<768){assert.equal(s.cursor,null,`${label}: mobile cursor`);assert.equal(s.dock,'sheet');assert(s.pillProtectedTextOverlap<=1,`${label}: Show me pill covers highlighted content`);}
  else{assert(s.cursor&&s.imageReady,`${label}: supplied cursor image not loaded`);assert(Math.abs(s.cursor.w-25.5)<0.1,`${label}: cursor must be 25% smaller`);}
   if(s.cursor){
     assert(s.tip.x>=s.ring.x-1&&s.tip.x<=s.ring.x+s.ring.w+1&&s.tip.y>=s.ring.y-1&&s.tip.y<=s.ring.y+s.ring.h+1,`${label}: cursor tip is outside its highlighted section`);
     assert(s.target,`${label}: no real bound target`);
     assert(s.cardCornerDistance<=20,`${label}: card detached ${s.cardCornerDistance.toFixed(1)}px from cursor tail`);
     assert(s.widget.x>=15.5&&s.widget.y>=s.headerBottom+15.5&&s.widget.x+s.widget.w<=s.width-15.5&&s.widget.y+s.widget.h<=s.height-15.5,`${label}: card lacks viewport margin`);
     assert(Math.abs(s.widget.w-300)<1,`${label}: desktop card width`);
     const t=s.target,w=s.widget,p=s.tip;
     assert(p.y>=t.y+t.h&&w.y>=p.y || p.y<=t.y&&w.y+w.h<=p.y || p.x>=t.x+t.w&&w.x>=p.x || p.x<=t.x&&w.x+w.w<=p.x,`${label}: cursor is not between target and caption`);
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
    const row=document.querySelector('[data-guide-cursor-target]')?.closest('[data-guide-match-id]')?.getAttribute('data-guide-match-id')
      ?? document.querySelector('[data-guide-locked]')?.getAttribute('data-guide-match-id');
    const selector=h.target.replace(/\{row\}/g,row?CSS.escape(row):'__none__');
    const el=[...document.querySelectorAll(selector)].find(el=>el.getBoundingClientRect().width>1&&el.getBoundingClientRect().height>1);
    const source=(h.attr?el?.getAttribute(h.attr):el?.textContent)??'';
    const picked=h.pick?new RegExp(h.pick).exec(source):null;
    const expected=h.pick?(picked?.[1]??picked?.[0]??'').trim():h.phrase;
    return {
      text:el?.textContent??'',
      label:el?.getAttribute('aria-label')??'',
      source,expected,markSource:document.querySelector('[data-guide-mark-target="true"]')?.textContent??source,
      phrase:document.querySelector('[data-testid="guide-pointer-phrase"]')?.textContent,
      markers:document.querySelectorAll('[data-testid="guide-mark"]').length,
    };
  },beat.highlight);
  assert(result.markers>0,`${label}: page marker missing`);
  assert(result.expected,`${label}: marker must resolve to real page words`);
  const captionPhrase = beat.body.includes('{mark}') || beat.body.toLowerCase().includes(result.expected.toLowerCase())
    ? result.expected
    : await p.evaluate(async ({ title, body }) => (await import('/src/components/demo/walkthrough-data.ts')).tourCaptionCopy(title, body)?.captionPhrase, { title: beat.title, body: beat.body });
  assert(captionPhrase,`${label}: replacement copy needs a corresponding caption highlight`);
  assert.equal(result.phrase?.toLowerCase(),captionPhrase.toLowerCase(),`${label}: widget must highlight the approved corresponding words`);
  const phraseSource=result.markSource.toLowerCase().includes(result.expected.toLowerCase())?result.markSource:result.source;
  const at=phraseSource.toLowerCase().indexOf(result.expected.toLowerCase());
  const letter=c=>!!c&&/[\p{L}\p{N}]/u.test(c);
  assert(!(letter(result.expected[0])&&letter(phraseSource[at-1])),`${label}: phrase starts inside a word`);
  assert(!(letter(result.expected.at(-1))&&letter(phraseSource[at+result.expected.length])),`${label}: phrase ends inside a word`);
  if(label.includes('/demo/coliving')&&label.includes('people/dreams')){
    assert.equal(result.expected,'I moved here three weeks ago and know nobody outside work.');
  }
  if(label.includes('/demo/coliving')&&result.label.includes('Career introductions:')){
    assert(result.label.includes('8 wanted, 1 offered'),`${label}: career gap must be 8 and 1`);
  }else{
    assert(result.source.toLowerCase().includes(result.expected.toLowerCase()),`${label}: marker phrase must really appear on the page`);
  }
}
try{
  for(const viewport of sizes)for(const pack of packs){
    const ctx=await browser.newContext({viewport,reducedMotion:process.env.DEMO_WALK_MOTION??'no-preference'});
    ctx.setDefaultTimeout(15000);
    await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin});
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
          window.__walkClicks.push({tour:el.getAttribute('data-tour'),row:el.matches('.mi-row'),text:el.textContent,href:el.getAttribute('href'),path:location.pathname+location.search});
        }
      },true);
    });
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    for(const role of roles){
    const label=`${pack} ${role} ${viewport.width}x${viewport.height}`;
    await p.goto(`${origin}${pack}/org/events/e3?tab=people`);
    // Keep the same browser session across both real tours, including completion.
    await p.evaluate(async()=>{
      const {setTour}=await import('/src/components/demo/demo-config.ts');
      setTour(t=>({...t,welcomed:false,active:false}));
    });
    await p.getByTestId(`button-welcome-${role}`).click();
    const model=await p.evaluate(async({role,coliving})=>{
      const {walkthroughFor}=await import('/src/components/demo/walkthrough-data.ts');
      return walkthroughFor(role,{eventId:'e1'},coliving);
    },{role,coliving:pack.endsWith('coliving')});
    for(const step of model.steps)for(const b of step.beats){
      assert(words(b.body)<=35,`${label}: ${step.id}/${b.id} copy exceeds35 words`);
      assert(words(b.title)<=6,`${label}: title exceeds6 words`);
    }
    const stops=model.steps.filter(s=>!s.kind||s.kind==='beats');
    assert.equal(stops.length,6,`${label}: exactly six content stops`);
    for(const stop of stops){
      const added=role==='organizer'&&['people','matches','create'].includes(stop.id);
      assert.equal(stop.beats.length,added?3:2,`${label}: unexpected beat count at ${stop.id}`);
      const twoMarks=role==='organizer'&&['people','week'].includes(stop.id)||role==='attendee'&&stop.id==='conversation'&&pack==='/demo';
      assert.equal(stop.beats.filter(b=>b.highlight).length,twoMarks?2:1,`${label}: unexpected highlights at ${stop.id}`);
    }
    if(role==='organizer'){
      for(const [stop,ids] of Object.entries({people:['page','dreams','gives'],matches:['page','accept','accepted'],create:['page','type','save']})){
        assert.deepEqual(model.steps.find(s=>s.id===stop).beats.map(b=>b.id),ids,`${label}: insertion order at ${stop}`);
      }
    }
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
        const card=p.getByTestId('guide-closing-card'),copyId=`button-copy-demo-link-${role}`;
        assert.equal(await card.locator('.demo-kicker').textContent(),`${role==='organizer'?'Community team':'Resident'} tour · Try a pilot`);
        assert.equal(await card.locator('h2').textContent(),'Try it with your community.');
        assert(await card.getByText('Start a free pilot with one community, cohort, or event. Most are ready in about a week.',{exact:true}).isVisible());
        const both=roles.indexOf(role)>0;
        assert.equal(await card.getByTestId('button-tour-switch').count(),both?0:1,`${label}: completed tours must hide the opposite-tour button`);
        if(!both)assert.equal(await card.getByTestId('button-tour-switch').textContent(),`See the ${role==='attendee'?'organizer':'resident'} tour`);
        const actions=await card.locator('.demo-btn').evaluateAll(nodes=>nodes.map(n=>({id:n.dataset.testid,primary:n.classList.contains('demo-btn-primary')})));
        assert.deepEqual(actions.map(a=>a.id),both?[copyId,'link-pilot-email']:['button-tour-switch',copyId,'link-pilot-email']);
        assert.deepEqual(actions.filter(a=>a.primary).map(a=>a.id),[both?copyId:'button-tour-switch']);
        assert.equal(await card.getByTestId('link-pilot-email').getAttribute('href'),'mailto:hello@dream.inc');
        assert.equal(await card.getByTestId('link-pilot-email').textContent(),'Email hello@dream.inc');
        assert.equal(await card.getByTestId('guide-closing-share').textContent(),'Send this to a colleague so they can try it too.');
        for(const id of ['button-closing-back','button-tour-finish','button-closing-close']){
          assert(!(await card.getByTestId(id).getAttribute('class')).includes('demo-btn'),`${label}: ${id} must stay quiet`);
        }
        await card.getByTestId(copyId).click();
        await p.waitForFunction(id=>document.querySelector(`[data-testid="${id}"]`)?.textContent==='Link copied',copyId);
        assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),await p.evaluate(async()=>(await import('/src/components/demo/demo-config.ts')).packRootUrl()));
        await p.screenshot({path:`${out}/${pack.endsWith('coliving')?'coliving':'default'}-${role}-${viewport.width}-closing.png`});
        await card.getByTestId('button-closing-back').click();
        await p.getByTestId('guide-story-card').getByRole('button',{name:/Next|Continue/i}).click();
        await p.getByTestId(role==='organizer'?'button-closing-close':'button-tour-finish').click();
        assert.equal(await p.getByTestId('guide-closing-card').count(),0);
        closed=true;break;
      }
      const s=await verifyOrCollect(p,label);
      assert.equal(s.chapterCount,0,`${label}: obsolete chapter row`);
      assert(!/\/(?:events\/e3|onboard\?e=e3)/.test(p.url()),`${label}: tour did not start in first community`);
      const baseKey=`${s.step}/${s.beat}`,key=`${baseKey}/${s.outcome}`;
      const b=model.steps.find(step=>step.id===s.step)?.beats.find(b=>b.id===s.beat);
      assert(b,`${label}: unknown beat ${baseKey}`);
      const copy=explanations.get(s.step)??new Set();copy.add(`${s.title}|${s.body}`);explanations.set(s.step,copy);
      assert(copy.size<=model.steps.find(step=>step.id===s.step).beats.length,`${label}: unexpected explanations at ${s.step}`);
      const progress=await p.locator('.wt-progress span').evaluateAll(nodes=>nodes.map(n=>n.dataset.on));
      assert.equal(progress.length,model.steps.reduce((n,step)=>n+step.beats.length,0),`${label}: progress segments must count every beat`);
      assert.equal(progress.indexOf('now'),[...reached].filter(k=>!k.endsWith('/true')).length,`${label}: progress must follow the current beat`);
      if(role==='organizer'&&s.step==='matches'&&s.beat==='accepted'){
        assert(s.targetText?.includes('Accepted'),`${label}: confirmation must point at the accepted match`);
        assert(s.targetContext?.trim(),`${label}: accepted confirmation must not ring empty space`);
        assert.equal(await p.locator('[data-guide-locked]').count(),1,`${label}: keep the accepted row in place`);
      }
      if(role==='organizer'&&s.step==='create'&&s.beat==='type'){
        const options=await p.locator('[data-tour="guide-community-type"] button').allTextContents();
        assert.deepEqual(options,['Dinner','Accelerator cohort','Alumni community','Residents community']);
      }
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
      if(!run&&['invite','matches','conversation','analytics','share','people','week'].includes(s.step))await p.screenshot({path:`${out}/${pack.endsWith('coliving')?'coliving':'default'}-${role}-${viewport.width}-${s.step}-${s.beat}.png`});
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
    await writeFile(`${out}/${reportName}.json`,JSON.stringify({results,errors,forbidden,failures},null,2));
    }
    await ctx.close();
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
