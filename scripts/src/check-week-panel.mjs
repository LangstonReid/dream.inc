import {chromium} from '../../src/server/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';

const out='generated-artifacts/week-panel',origin='http://localhost:80';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const results=[],errors=[],blocked=[],coverage={find:0,reminder:0,thanks:0,stories:0,editing:0,expand:0,expiry:0};
// Continue only when a scoped fix leaves all completed cases unchanged.
if(process.argv.includes('--continue')){
  const previous=JSON.parse(await readFile(`${out}/failure.json`,'utf8'));
  results.push(...previous.results);errors.push(...previous.errors);blocked.push(...previous.blocked);Object.assign(coverage,previous.coverage);
}
const rgb=s=>(s.match(/[\d.]+/g)??[]).slice(0,3).map(Number);
const lum=rgb=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
const contrast=(fg,bg)=>{const[a,b]=[lum(rgb(fg)),lum(rgb(bg))].sort((a,b)=>b-a);return(a+.05)/(b+.05);};
try{
  for(const pack of ['/demo','/demo/coliving'])for(const scope of ['community','organisation'])for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
    if(results.some(r=>r.pack===pack&&r.scope===scope&&r.viewport.width===viewport.width))continue;
    const mobile=viewport.width<1024,label=`${pack} ${scope} ${viewport.width}`;
    const context=await browser.newContext({viewport,hasTouch:mobile});
    await context.route('**/*',r=>{
      const req=r.request(),url=new URL(req.url());
      if(!['GET','HEAD'].includes(req.method())||url.pathname.startsWith('/api/')||/supabase\.|resend\./.test(url.hostname)){
        blocked.push(`${req.method()} ${url.pathname}`);return r.abort();
      }
      return r.continue();
    });
    await context.addInitScript(()=>{
      localStorage.setItem('dream-demo-welcome-coliving','1');
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.__copied=text;}},configurable:true});
    });
    const p=await context.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    const path=scope==='community'?'/org/events/e1?tab=analytics':'/org/analytics';
    await p.goto(`${origin}${pack}${path}`);
    await p.getByTestId('community-analytics').waitFor();
    if(await p.getByTestId('demo-welcome').count())await p.getByTestId('button-welcome-explore').click();
    if(await p.getByTestId('range-all').count())await p.getByTestId('range-all').click();
    const panel=p.locator('[data-tour="week-panel"]');
    await panel.scrollIntoViewIfNeeded();
    assert.equal(await panel.count(),1,label);
    assert.equal(await panel.locator('[data-tour="week-attention"]').count(),1);
    assert.equal(await panel.locator('[data-tour="week-helpers"]').count(),1);
    assert.equal(await panel.getByRole('tab').count(),0);
    assert.equal(await panel.getByText('All communities',{exact:true}).count(),0);
    const box=await panel.boundingBox();
    if(!mobile)assert(box.height<=520,`${label}: panel height ${box.height}`);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${label}: horizontal overflow`);
    const attention=p.locator('.wp-row'),helpers=p.locator('.wp-helper'),n=await attention.count(),helperCount=await helpers.count();
    assert(n<=4,`${label}: more than four initial attention rows`);
    assert(await helpers.count()<=5);
    for(const row of await attention.all()){
      const r=await row.boundingBox();
      if(!mobile)assert(r.height>=56&&r.height<=64,`${label}: row height ${r.height}`);
      const reason=row.locator('.wp-reason');
      assert.equal(await reason.getAttribute('title'),await reason.textContent());
      assert.equal(Math.round((await row.locator('.wp-who > :first-child').boundingBox()).width),28);
      const tags=await row.locator('.wp-tag').count();assert.equal(tags,scope==='organisation'?1:0);
      for(const action of await row.locator('.wp-acts > *').all()){
        const b=await action.boundingBox();
        assert(mobile?b.height>=44:Math.abs(b.height-32)<1,`${label}: action height ${b.height}`);
      }
      assert.equal(await row.getByRole('button',{name:'Mark as handled',exact:true}).getAttribute('title'),'Mark as handled');
    }
    for(const row of await helpers.all())assert.equal(await row.locator('.wp-tag').count(),scope==='organisation'?1:0);
    const colorPairs=await panel.locator('.wp-reason,.wp-n,.wp-tag,.wp-rank,.wp-count,.wp-empty').evaluateAll(els=>els.map(el=>{
      let bg=el;while(bg&&getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)')bg=bg.parentElement;
      return{fg:getComputedStyle(el).color,bg:bg?getComputedStyle(bg).backgroundColor:'rgb(255,255,255)'};
    }));
    for(const c of colorPairs)assert(contrast(c.fg,c.bg)>=4.5,`${label}: contrast ${contrast(c.fg,c.bg)}`);
    const expanded=p.getByTestId('button-attention-toggle');
    if(await expanded.count()){
      const total=Number((await expanded.textContent()).match(/\d+/)[0]);
      await expanded.click();assert.equal(await attention.count(),total);
      await expanded.click();assert.equal(await attention.count(),Math.min(total,4));coverage.expand++;
    }
    const dates=await attention.evaluateAll(els=>els.map(el=>Date.parse(el.dataset.waitingSince)));
    assert(dates.every((v,i)=>Number.isFinite(v)&&(!i||dates[i-1]<=v)),`${label}: not oldest first`);
    // Every explanatory popover works with a mouse/tap and keyboard focus.
    for(const name of ['Needs attention','Top helpers','Stories']){
      const info=panel.getByRole('button',{name:`About ${name}`,exact:true});
      if(mobile)await info.tap();else await info.click();
      assert.equal(await info.getAttribute('aria-expanded'),'true');
      await p.keyboard.press('Escape');
      await info.focus();await p.keyboard.press('Tab');await p.keyboard.press('Shift+Tab');
      assert.equal(await info.getAttribute('aria-expanded'),'true',`${label}: info must open on keyboard focus`);
      await p.keyboard.press('Escape');
    }
    if(n){
      const id=await attention.first().getAttribute('data-testid');
      await attention.first().getByRole('button',{name:'Mark as handled',exact:true}).click();
      assert.equal(await p.getByTestId(id).count(),0);
      await p.getByRole('button',{name:'Undo',exact:true}).click();
      await p.getByTestId(id).waitFor();
    }
    const reminder=panel.locator('button[data-testid^="button-action-"]').first();
    if(await reminder.count()){
      await reminder.click();
      await p.getByTestId('input-draft-body').waitFor();
      assert((await p.getByTestId('input-draft-body').inputValue()).length>20);
      await p.getByTestId('input-draft-subject').fill('A friendly reminder');
      await p.getByTestId('button-copy-draft').click();
      assert((await p.evaluate(()=>window.__copied)).startsWith('A friendly reminder\n'));
      assert((await p.getByTestId('link-open-email').getAttribute('href')).startsWith('mailto:?subject='));
      await p.getByTestId('button-mark-handled').click();
      await p.getByRole('button',{name:'Undo',exact:true}).click();coverage.reminder++;
    }
    const thanks=panel.locator('[data-testid^="button-thanks-"]').first();
    if(await thanks.count()){
      const testid=await thanks.getAttribute('data-testid');
      await thanks.click();
      assert((await p.getByTestId('input-draft-subject').inputValue()).startsWith('Thank you from '));
      assert((await p.getByTestId('input-draft-body').inputValue()).includes('Thank you for making time'));
      await p.getByTestId('button-mark-handled').click();
      assert.equal(await p.getByTestId(testid).count(),0);
      await p.getByRole('button',{name:'Undo',exact:true}).click();
      await p.getByTestId(testid).waitFor();coverage.thanks++;
    }
    const stories=p.getByTestId('button-open-stories');
    if(pack==='/demo'&&scope==='organisation'&&!mobile&&!await stories.count()){
      assert((await p.getByTestId('card-stories').textContent()).includes('No stories yet. They appear after a match leads to progress.'));
      // Exercise editable stories by continuing an existing fictional
      // conversation to five messages, isolated to this browser context.
      await p.evaluate(async()=>{
        const {computeCommunityMetrics}=await import('/src/lib/community-analytics.ts');
        const {getMatches,getThreads}=await import('/src/lib/selectors.ts');
        const {saveState}=await import('/src/lib/store.tsx');
        const state=Object.values(localStorage).map(raw=>{try{return JSON.parse(raw);}catch{return null;}}).find(s=>s?.extraMatches&&s?.analytics&&s?.attendee);
        if(!state)throw new Error('No fictional browser state');
        const accepted=new Set(getMatches(state).filter(m=>m.status==='accepted').map(m=>m.id));
        const thread=getThreads(state).find(t=>accepted.has(t.matchId)&&t.messages.length);
        if(!thread)throw new Error('No existing fictional conversation for story fixture');
        const at=new Date().toISOString();
        state.sent={...state.sent,[thread.id]:[...(state.sent[thread.id]??[]),...Array.from({length:Math.max(0,5-thread.messages.length)},()=>({
          ...thread.messages.at(-1),id:crypto.randomUUID(),at,
        }))]};
        if(!computeCommunityMetrics(state,undefined,'all').stories.length)throw new Error('Fictional conversation did not yield a story');
        if(!saveState(state))throw new Error('Could not save isolated fictional conversation');
      });
      await p.reload();await stories.waitFor();
    }
    if(await stories.count()){
      await stories.click();
      const checkbox=p.locator('[data-testid^="toggle-story-"]').first();
      const old=await checkbox.isChecked(),checkboxId=await checkbox.getAttribute('data-testid');
      await checkbox.setChecked(!old);
      let originalText;
      const editor=p.locator('[data-testid^="input-story-"]').first();
      if(await editor.count()){
        originalText=await editor.inputValue();
        await editor.fill(originalText+'\nAn anonymous community example.');coverage.editing++;
      }
      await p.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click();
      await p.getByRole('dialog').waitFor({state:'hidden'});
      assert(await stories.evaluate(el=>el===document.activeElement),`${label}: story dialog focus restoration`);
      await stories.click();
      await p.getByTestId(checkboxId).waitFor();
      assert.equal(await p.getByTestId(checkboxId).isChecked(),!old);
      if(originalText)assert.equal(await editor.inputValue(),originalText+'\nAn anonymous community example.');
      await p.getByTestId(checkboxId).setChecked(old);
      if(originalText)await editor.fill(originalText);
      await p.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click();
      await p.getByRole('dialog').waitFor({state:'hidden'});coverage.stories++;
    }else assert((await p.getByTestId('card-stories').textContent()).includes('No stories yet. They appear after a match leads to progress.'));
    if(coverage.expiry===0&&n){
      await attention.first().getByRole('button',{name:'Mark as handled',exact:true}).click();
      await p.mouse.move(0,0);await p.waitForTimeout(5400);
      assert.equal(await p.getByRole('button',{name:'Undo',exact:true}).isVisible(),false,`${label}: Undo toast did not expire`);
      coverage.expiry++;
    }
    await panel.screenshot({path:`${out}/${pack.endsWith('coliving')?'coliving':'default'}-${scope}-${viewport.width}.png`});
    const find=panel.locator('a[data-testid^="link-find-match-"]').first();
    if(await find.count()){
      const href=await find.getAttribute('href');
      await find.click();await p.waitForURL(url=>url.pathname+url.search===href);
      assert.equal(new URL(p.url()).searchParams.get('tab'),'matches');
      assert(new URL(p.url()).searchParams.get('person'));coverage.find++;
    }
    results.push({pack,scope,viewport,height:box.height,initialAttention:n,helpers:helperCount});
    console.log('PASS',label,`panel ${Math.round(box.height)}px`,JSON.stringify(coverage));
    await context.close();
  }
  for(const [key,n] of Object.entries(coverage))assert(n>0,`Missing action coverage: ${key}`);
  assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
  await writeFile(`${out}/report.json`,JSON.stringify({results,coverage,errors,blocked},null,2));
}catch(error){
  for(const c of browser.contexts())for(const p of c.pages())await p.screenshot({path:`${out}/failure.png`}).catch(()=>{});
  await writeFile(`${out}/failure.json`,JSON.stringify({error:String(error),results,coverage,errors,blocked},null,2));throw error;
}finally{await browser.close();}
