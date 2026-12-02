import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {chromium} from '../../src/server/node_modules/playwright/index.mjs';

const out='generated-artifacts/landing-phase-1';
await mkdir(out,{recursive:true});
const baseline=JSON.parse(await readFile('scripts/fixtures/landing-phase-one-baseline.json','utf8'));
for(const [path,hash] of Object.entries(baseline.hashes)){
  assert.equal(createHash('sha256').update(await readFile(path)).digest('hex'),hash,`${path} changed outside landing scope`);
}

// Exercise the real content config's production gate without changing the app.
const content=await readFile('artifacts/dream/src/content/landing.ts','utf8');
const production=stripTypeScriptTypes(content).replaceAll('import.meta.env.MODE',JSON.stringify('production'));
const config=await import(`data:text/javascript;base64,${Buffer.from(production).toString('base64')}`);
assert.equal(config.IS_PRODUCTION,true);
assert.equal(config.showStat(config.HERO_PROOF),false);
assert(config.PILOTS.every(pilot=>!config.showStat(pilot)));
assert.equal(config.PILOT_LOGOS.permissionConfirmed,false);

const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const errors=[],results=[];
const sections=['hero','statement','logos','why','how','organizer','pricing','founders','faq','final-cta'];
const placeholders=['[Support level]','[Member limit, if any]','[Founder video thumbnail]',
  '[Langston to supply: storage, who can see what, no selling of data, deletion on request.]'];
try{
  for(const width of [1440,390]){
    const context=await browser.newContext({viewport:{width,height:width===390?844:900}});
    await context.route('**/*',route=>{
      const request=route.request(),url=new URL(request.url());
      return !['GET','HEAD'].includes(request.method())||url.pathname.startsWith('/api/')
        ?route.abort():route.continue();
    });
    const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://localhost:80/');
    const root=page.getByTestId('page-landing');
    await root.waitFor();
    assert.equal(await root.locator('h1').count(),1);
    assert.equal(await root.locator('main > section').count(),sections.length);
    assert.equal(await root.locator('header').count(),1);
    assert.equal(await root.locator('footer').count(),1);
    assert(await page.getByTestId('notice-preview-verification').isVisible());
    assert(!await page.getByTestId('button-open-demo').isVisible(),'Old floating demo button overlaps the new page');
    assert.equal(await page.locator('iframe').count(),0);
    assert.equal(await page.getByTestId('button-hero-get-started').getAttribute('href'),'/org/events/new');
    assert.equal(await page.getByTestId('button-hero-demo').getAttribute('href'),'/demo/org/events/e2?tab=people');
    assert.equal(await page.getByTestId('button-plan-event').getAttribute('href'),'/org/events/new?plan=event');
    assert.equal(await page.getByTestId('button-plan-community').getAttribute('href'),'/org/events/new?plan=community');
    const copy=await root.textContent();
    for(const placeholder of placeholders)assert(copy.includes(placeholder),`Missing literal placeholder: ${placeholder}`);
    assert(!copy.includes('—'));
    assert(!/\b(magic(al)?|algorithm|machine learning|unlock|supercharge|seamless|leverage|revolutioni[sz]e|game-?changing)\b/i.test(copy));
    assert(!/\bAI\b/.test(copy)); // Preserve the explicitly supplied partner proper name Najoh.ai.
    assert((await page.getByTestId('text-quote-example').textContent()).includes('Example'));
    assert.equal(await root.locator('[data-phase="static-stage"]').count(),6);
    for(const stage of await root.locator('[data-phase="static-stage"]').all()){
      assert((await stage.textContent()).includes('Sample data'));
    }
    let previous=-Infinity;
    for(const id of sections){
      const section=page.getByTestId(`section-${id}`);
      await section.scrollIntoViewIfNeeded();
      const box=await section.boundingBox();
      const top=box.y+await page.evaluate(()=>scrollY);
      assert(top>previous,`Wrong section order: ${id}`);previous=top;
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Horizontal overflow at ${width}: ${id}`);
      const overflow=await section.evaluate(el=>[...el.querySelectorAll('*')].filter(node=>{
        const box=node.getBoundingClientRect(),style=getComputedStyle(node);
        return style.display!=='none'&&box.width>0&&(box.left<-.5||box.right>innerWidth+.5);
      }).map(node=>node.className).filter(name=>typeof name==='string'&&!name.includes('sr-only')));
      assert.deepEqual(overflow,[],`Content outside viewport: ${width} ${id}`);
      if(['hero','how','pricing','faq','final-cta'].includes(id)){
        await page.screenshot({path:`${out}/${id}-${width}.png`});
      }
    }
    const nav=page.getByTestId('landing-nav');
    if(width===390){
      const trigger=page.getByTestId('button-menu');
      await trigger.click();await page.getByTestId('marketing-nav-menu').waitFor();
      assert(await page.getByTestId('link-mobile-product').isVisible());
      await page.keyboard.press('Escape');
      assert(!await page.getByTestId('marketing-nav-menu').isVisible());
      assert(await trigger.evaluate(el=>el===document.activeElement),'Focus not restored to menu');
    }else assert(await nav.getByTestId('link-product').isVisible());
    await page.getByTestId('button-faq-review').click();
    assert.equal(await root.locator('.lp-faq__item[open]').count(),1);
    assert.equal(await page.getByTestId('faq-review').getAttribute('open'),'');
    assert.equal(await root.evaluate(el=>el.getAnimations({subtree:true}).filter(a=>a.playState==='running').length),0);
    results.push({width,sections:sections.length,logoPreserved:true,placeholders:placeholders.length,
      links:true,mobileMenu:width===390?'passed':'not applicable',overflow:false,animation:false});
    await context.close();
  }
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  for(const [path,expected] of Object.entries(baseline.pages)){
    await page.goto('http://localhost:80'+path);await page.locator('h1').first().waitFor();
    const actual=await page.evaluate(()=>{
      const body=getComputedStyle(document.body),heading=getComputedStyle(document.querySelector('h1'));
      return{bodyFont:body.fontFamily,bodyBackground:body.backgroundColor,headingFont:heading.fontFamily,headingSize:heading.fontSize};
    });
    assert.deepEqual(actual,expected,`Styles leaked into ${path}`);
    if(path==='/pricing'||path==='/join')assert(await page.getByTestId('button-open-demo').isVisible(),`Demo entry hidden on ${path}`);
  }
  await context.close();assert.deepEqual(errors,[]);
  const report={results,productionProofSuppressed:true,otherRouteStylesUnchanged:true,browserErrors:errors};
  await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
}finally{await browser.close();}
