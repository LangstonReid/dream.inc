import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '../../src/server/node_modules/playwright/index.mjs';

const out='generated-artifacts/landing-value';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const errors=[];
const expected=[
  ['01','Know your community','See what your members want most, and what they can offer each other.'],
  ['02','Prove your value','Every introduction tracked, from who met whom and why to what came of it.'],
  ['03','Keep members coming back','Members can point to exactly what their membership gave them.'],
  ['04','Earn more from it','Matching becomes a member benefit you can charge for.'],
];
try {
  for(const width of [1440,1280,768,390]){
    const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'no-preference'});
    page.on('pageerror',error=>errors.push(`${width}: ${error.message}`));
    await page.goto('http://localhost:80/');
    const section=page.getByTestId('section-value');
    await section.waitFor();
    assert.equal(await page.locator('.lp-walk').count(),0,'Old seven-bullet block remains');
    assert.equal(await page.locator('#customers').evaluate(el=>!!(el.compareDocumentPosition(document.querySelector('#value'))&Node.DOCUMENT_POSITION_FOLLOWING)),true);
    assert.equal(await page.locator('[data-testid="section-organizer"]').evaluate(el=>!!(el.compareDocumentPosition(document.querySelector('#value'))&Node.DOCUMENT_POSITION_FOLLOWING)),true);
    assert.equal(await page.locator('#value').evaluate(el=>!!(el.compareDocumentPosition(document.querySelector('#pricing'))&Node.DOCUMENT_POSITION_FOLLOWING)),true);
    assert.equal(await section.locator('h2#value-title').innerText(),'Every introduction is made in your name. So is the credit.');
    assert.equal(await page.locator('.lp-statement .sr-only').innerText(),"Dream matches the people in your organization's network, event, or membership club based on specific skills, opportunities, and physical things they can offer each other. Then dream facilitates the introduction.");
    const cards=section.locator('ul > li');
    assert.equal(await cards.count(),4);
    for(let i=0;i<4;i++){
      assert.deepEqual(await cards.nth(i).evaluate(el=>[
        el.querySelector('.lp-value__num')?.textContent?.trim(),
        el.querySelector('h3')?.textContent?.trim(),
        el.querySelector('p')?.textContent?.trim(),
      ]),expected[i]);
      assert.equal(await cards.nth(i).locator('svg[aria-hidden="true"]').count(),1);
    }
    assert.equal(await page.locator('.lp-value__line').first().evaluate(el=>getComputedStyle(el).color),'rgb(64, 55, 46)');
    const columns=await page.evaluate(()=>getComputedStyle(document.querySelector('.lp-value__grid')).gridTemplateColumns.split(' ').length);
    assert.equal(columns,width>=1024?4:width>=480?2:1,`Wrong grid at ${width}`);
    await section.scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('#value').dataset.state==='in');
    await page.waitForFunction(()=>[...document.querySelectorAll('.lp-value__icon svg > *')].every(el=>parseFloat(getComputedStyle(el).strokeDashoffset)===0),null,{timeout:4000});
    const cardBoxes=await cards.locator('.lp-value__card').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().height));
    assert(Math.max(...cardBoxes)-Math.min(...cardBoxes)<1,`Cards not equal height at ${width}: ${cardBoxes}`);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Horizontal overflow at ${width}`);
    if(width===1440||width===390)await section.screenshot({path:`${out}/value-${width}.png`});

    await page.locator('#customers').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await page.waitForTimeout(100);
    if(width<1280)await page.getByTestId('button-menu').click();
    const productLink=page.getByTestId(width<1280?'link-mobile-product':'link-product');
    assert.equal(await productLink.getAttribute('aria-current'),null,'Product becomes active inside the dark customer section');
    await page.locator('#how').evaluate(el=>window.scrollTo({top:scrollY+el.getBoundingClientRect().top-innerHeight*.4,behavior:'instant'}));
    await page.waitForFunction(w=>document.querySelector(w<1280?'[data-testid="link-mobile-product"]':'[data-testid="link-product"]')?.getAttribute('aria-current')==='location',width);
    if(width<1280)await page.getByTestId('button-menu').click();
    await page.close();
  }
  const reduced=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  reduced.on('pageerror',error=>errors.push(`reduced: ${error.message}`));
  await reduced.goto('http://localhost:80/');
  const section=reduced.getByTestId('section-value');
  await section.waitFor();
  assert.equal(await section.getAttribute('data-state'),'static');
  await section.scrollIntoViewIfNeeded();
  await reduced.waitForFunction(()=>document.querySelector('#value').dataset.state==='static');
  assert.equal(await reduced.locator('.lp-value__head').evaluate(el=>getComputedStyle(el).opacity),'1');
  assert.deepEqual(errors,[]);
  console.log('Value section passed copy, order, layout (4/2/1 columns), equal heights, icon draw, reduced motion and active-nav checks.');
} finally { await browser.close(); }
