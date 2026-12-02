import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from '../../src/server/node_modules/playwright/index.mjs';

const out='generated-artifacts/landing-complete';
await mkdir(out,{recursive:true});
const baseline=JSON.parse(await readFile('scripts/fixtures/landing-phase-one-baseline.json','utf8'));
const approvedLoading=JSON.parse(await readFile('scripts/fixtures/startup-loading-baseline.json','utf8'));
for(const [file,hash] of Object.entries(baseline.hashes)){
  const expected=file==='artifacts/dream/src/App.tsx'?approvedLoading.appHash:approvedLoading.sourceHashes[file]??hash;
  assert.equal(createHash('sha256').update(await readFile(file)).digest('hex'),expected,`Unapproved source change: ${file}`);
}
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const errors=[],results=[],events=[];
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function eventually(check,label,timeout=5000){
  const end=Date.now()+timeout;
  while(Date.now()<end){if(await check())return;await sleep(80);}
  throw new Error(label);
}
async function overflow(page,label){
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Horizontal overflow: ${label}`);
}
async function primaryCount(page){
  return page.evaluate(()=>[...document.querySelectorAll('.lp a.lp-btn--primary,.lp button.lp-btn--primary')].filter(el=>{
    const box=el.getBoundingClientRect();
    if(box.bottom<=0||box.top>=innerHeight||box.right<=0||box.left>=innerWidth||!box.width||!box.height)return false;
    for(let parent=el;parent;parent=parent.parentElement){
      const style=getComputedStyle(parent);
      if(style.display==='none'||style.visibility==='hidden'||Number(style.opacity)===0||parent.getAttribute('aria-hidden')==='true')return false;
    }
    return true;
  }).length);
}
try{
  for(const width of [1440,390]){
    for(const reduced of [false,true]){
      const context=await browser.newContext({viewport:{width,height:width===390?844:900},
        reducedMotion:reduced?'reduce':'no-preference',isMobile:width===390,hasTouch:width===390});
      await context.addInitScript(()=>{
        window.__landingEvents=[];
        addEventListener('dream:landing-event',event=>window.__landingEvents.push(event.detail));
      });
      await context.route('**/*',route=>{
        const request=route.request(),url=new URL(request.url());
        if(!['GET','HEAD'].includes(request.method())||url.pathname.startsWith('/api/')||url.hostname.includes('youtube'))
          return route.abort();
        return route.continue();
      });
      const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
      await page.goto('http://localhost:80/');
      const root=page.getByTestId('page-landing');await root.waitFor();
      assert.equal(await root.locator('h1').count(),1);
      await eventually(async()=>await primaryCount(page)<=1,'Duplicate purple CTA at hero');
      assert.equal(await page.locator('iframe').count(),0);
      assert.equal(await page.title(),'Dream: match the people in your community');
      assert((await page.locator('meta[name="description"]').getAttribute('content')).includes('Dream matches'));
      assert(!await page.getByTestId('button-open-demo').isVisible());
      await overflow(page,`${width} hero`);
      await page.screenshot({path:`${out}/hero-${width}-${reduced?'reduced':'motion'}.png`});

      // Verify a real CTA emits the configured event without leaving or creating data.
      const cta=page.getByTestId('button-hero-get-started');
      await cta.evaluate(el=>el.addEventListener('click',event=>event.preventDefault(),{once:true}));
      await cta.click();
      assert((await page.evaluate(()=>window.__landingEvents)).some(event=>event.name==='cta_click'));

      const statement=page.getByTestId('section-statement');
      if(reduced){
        const box=await statement.boundingBox();
        assert(box.height<2*(width===390?844:900),'Reduced-motion Statement still has long pinned travel');
      }else{
        const words=statement.locator('span[aria-hidden="true"]');
        assert(await words.count()>20,'Statement is not word-level');
        await statement.evaluate(el=>scrollTo({top:el.offsetTop-72,behavior:'instant'}));
        await sleep(100);
        const first=await words.evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).color));
        await statement.evaluate(el=>scrollTo({top:el.offsetTop+el.offsetHeight-innerHeight+100,behavior:'instant'}));
        await eventually(async()=>JSON.stringify(await words.evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).color)))!==JSON.stringify(first),
          'Statement did not fill on scroll');
        await statement.evaluate(el=>scrollTo({top:el.offsetTop-72,behavior:'instant'}));
        await eventually(async()=>JSON.stringify(await words.evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).color)))===JSON.stringify(first),
          'Statement did not reverse on scroll');
      }
      const how=page.getByTestId('section-how');
      for(let index=1;index<=5;index++){
        const step=page.getByTestId(`step-0${index}`);
        await step.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
        await eventually(async()=>{
          if(width<1024)return await step.getAttribute('data-active')==='true';
          const current=how.locator('[aria-current="step"]:visible');
          return await current.count()>0&&(await current.first().getAttribute('aria-label'))?.startsWith(`Step ${index}:`);
        },`Step ${index} did not become active at ${width}`);
        await overflow(page,`${width} step ${index}`);
        const stage=page.getByTestId(`visual-step-0${index}`).locator('visible=true').first();
        await eventually(()=>stage.count().then(count=>count===1),`Step ${index} visual was not shown`);
        assert((await stage.textContent()).toLowerCase().includes('sample data'),`Step ${index} has no sample label`);
      }
      if(width>=1024){
        const stepThree=how.locator('button[aria-label^="Step 3:"]:visible').first();
        await stepThree.click();
        await eventually(async()=>(await stepThree.getAttribute('aria-current'))==='step','Rail did not scroll to step three',7000);
      }else{
        assert(await page.getByTestId('bar-how-progress').isVisible());
        await page.getByTestId('step-03').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      }
      await sleep(reduced?80:650);
      await page.screenshot({path:`${out}/how-${width}-${reduced?'reduced':'motion'}.png`});

      const carousel=root.locator('[aria-roledescription="carousel"]');
      assert.equal(await carousel.count(),1);
      const next=carousel.getByRole('button',{name:/next/i}).first();
      await next.scrollIntoViewIfNeeded();await next.click();
      await next.focus();await page.keyboard.press('ArrowLeft');
      assert((await page.evaluate(()=>window.__landingEvents)).some(event=>event.name==='quote_nav'));

      const pricing=page.getByTestId('section-pricing');await pricing.scrollIntoViewIfNeeded();
      const eventChoice=page.getByTestId('radio-fit-event');
      const communityChoice=page.getByTestId('radio-fit-community');
      await eventChoice.check();assert(await eventChoice.isChecked());
      await communityChoice.check();assert(await communityChoice.isChecked());
      assert(!await eventChoice.isChecked());
      await eventually(async()=>await primaryCount(page)<=1,'Duplicate purple CTA in pricing');
      await overflow(page,`${width} pricing`);
      await page.screenshot({path:`${out}/pricing-${width}-${reduced?'reduced':'motion'}.png`});

      const founders=page.getByTestId('section-founders');await founders.scrollIntoViewIfNeeded();
      assert.equal(await page.locator('iframe').count(),0);
      await founders.getByRole('button',{name:/play/i}).click();
      const iframe=founders.locator('iframe');await iframe.waitFor({state:'attached'});
      assert((await iframe.getAttribute('src')).startsWith('https://www.youtube-nocookie.com/embed/NAiNaDbid10?'));
      assert(await iframe.getAttribute('title'));

      await page.getByTestId('button-faq-review').click();
      assert.equal(await root.locator('details[open]').count(),1);
      assert.equal(await page.getByTestId('faq-review').getAttribute('open'),'');
      const final=page.getByTestId('section-final-cta');await final.scrollIntoViewIfNeeded();
      await eventually(async()=>await primaryCount(page)<=1,'Duplicate purple CTA in final section');
      assert.equal(await final.locator('canvas').count(),1);
      await overflow(page,`${width} final`);
      await page.screenshot({path:`${out}/final-${width}-${reduced?'reduced':'motion'}.png`});
      events.push(...await page.evaluate(()=>window.__landingEvents));
      if(reduced){
        assert.equal(await root.evaluate(el=>el.getAnimations({subtree:true}).filter(animation=>animation.playState==='running'&&animation.effect?.getTiming().iterations===Infinity).length),0,
          'Infinite animation under reduced motion');
      }
      if(width===390){
        const trigger=page.getByTestId('button-menu');
        await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await trigger.click();
        await page.getByTestId('marketing-nav-menu').waitFor();await page.keyboard.press('Escape');
        assert(!await page.getByTestId('marketing-nav-menu').isVisible());
        assert(await trigger.evaluate(el=>el===document.activeElement));
      }
      results.push({width,reducedMotion:reduced,layout:true,statement:true,steps:true,pricing:true,carousel:true,video:true,faq:true});
      await context.close();
    }
  }
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://localhost:80/#faq-data');
  await eventually(()=>page.locator('#faq-data').evaluate(el=>el.open),'FAQ deep link did not open');
  await page.evaluate(()=>{location.hash='faq-wrong';});
  await eventually(()=>page.locator('#faq-wrong').evaluate(el=>el.open),'FAQ hash change did not open');
  for(const [url,expected] of Object.entries(baseline.pages)){
    await page.goto('http://localhost:80'+url);await page.locator('h1').first().waitFor();
    const actual=await page.locator('h1').first().evaluate(element=>{
      const body=getComputedStyle(document.body),heading=getComputedStyle(element);
      return{bodyFont:body.fontFamily,bodyBackground:body.backgroundColor,headingFont:heading.fontFamily,headingSize:heading.fontSize};
    });
    assert.deepEqual(actual,expected,`Styles leaked into ${url}`);
  }
  await context.close();
  assert.deepEqual(errors,[]);
  const names=[...new Set(events.map(event=>event.name))];
  for(const name of ['cta_click','howitworks_step_view','howitworks_dot_click','statement_complete','pricing_fit_select','video_play','faq_open','quote_nav'])
    assert(names.includes(name),`Event not emitted: ${name}`);
  const report={results,browserErrors:errors,eventNames:names,deepLinkedFaq:true,protectedSourcesAndOtherPageStylesUnchanged:true};
  await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{await browser.close();}
