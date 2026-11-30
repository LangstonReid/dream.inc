import {chromium} from '../../src/server/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';

const output='generated-artifacts/introduction-dropdown';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const results=[],errors=[];
try{
  for(const pack of ['/demo','/demo/coliving'])for(const width of [1440,390]){
    const context=await browser.newContext({viewport:{width,height:width===390?844:900}});
    // A preview check must never contact live data or send anything.
    await context.route('**/*',route=>!['GET','HEAD'].includes(route.request().method())
      ||new URL(route.request().url()).pathname.startsWith('/api/')?route.abort():route.continue());
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto('http://localhost:80'+pack+'/messages');
    if(await page.getByTestId('demo-welcome').count())await page.getByTestId('button-welcome-explore').click();
    await page.locator('[data-testid^="row-thread-"]').first().waitFor();
    if(width===390)await page.locator('[data-testid^="row-thread-"]').first().click();
    await page.getByTestId('live-thread-view').waitFor();
    const card=page.getByTestId('introduction-dropdown'),button=page.getByTestId('button-toggle-why');
    assert.equal((await button.textContent()).trim(),'Why you were introduced');
    assert.equal(await page.getByTestId('text-introduction-summary').count(),0);
    if(await button.getAttribute('aria-expanded')!=='true')await button.click();
    assert.equal(await card.locator('blockquote').count(),2);
    for(const quote of await card.locator('blockquote').all())assert((await quote.innerText()).length>20);
    const labels=await card.locator('figcaption').allTextContents();
    assert(labels.some(text=>text.startsWith('Dreamer ·')));
    assert(labels.some(text=>text.startsWith('Giver ·')));
    await button.focus();await page.keyboard.press('Enter');
    assert.equal(await button.getAttribute('aria-expanded'),'false');
    assert.equal(await card.locator('blockquote').count(),0);
    await page.keyboard.press('Enter');
    assert.equal(await button.getAttribute('aria-expanded'),'true');
    // Opening the explanation must not jump the stream back to its newest message.
    const toggleBox=await button.boundingBox(),paneBox=await page.getByTestId('pane-messages').boundingBox();
    assert(toggleBox&&paneBox&&toggleBox.y>=paneBox.y-1,'Expanded explanation jumped out of view');
    await card.scrollIntoViewIfNeeded();
    const composer=await page.locator('[data-tour="messages-composer"]').boundingBox();
    assert(composer&&composer.y+composer.height<=page.viewportSize().height+1);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:`${output}/${pack.endsWith('coliving')?'coliving':'default'}-${width}.png`});
    results.push({pack,width,collapsedTitleOnly:true,originalEntries:2,keyboardToggle:true,composerClear:true});
    await context.close();
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({results,browserErrors:errors},null,2));
}finally{await browser.close();}
