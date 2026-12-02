import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from '../../src/server/node_modules/playwright/index.mjs';

const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const results=[],errors=[],base='http://localhost:80';
try{
  for(const width of [1440,390]){
    const context=await browser.newContext({viewport:{width,height:width===390?844:900},reducedMotion:'reduce'});
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror',error=>errors.push(error.message));
    let appRequests=0;
    page.on('request',request=>{if(new URL(request.url()).pathname==='/src/App.tsx')appRequests++;});
    await page.goto(base);
    await page.getByTestId('page-landing').waitFor();
    assert.equal(appRequests,0,'Public homepage fetched the product app');
    await page.evaluate(()=>{window.__sameDocument='kept';});
    await page.getByRole('link',{name:'Privacy',exact:true}).click();
    await page.getByRole('heading',{name:/privacy/i}).first().waitFor();
    assert.equal(await page.evaluate(()=>window.__sameDocument),'kept','Handoff reloaded the document');
    assert.equal(appRequests,1);
    await page.goBack();
    await page.getByTestId('page-landing').waitFor();
    assert.equal(await page.evaluate(()=>window.__sameDocument),'kept');
    assert.equal(appRequests,1,'Back remounted the public bootstrap');
    await page.goto(`${base}/signin`);
    await page.locator('input[type="email"]').first().waitFor();
    await page.goto(`${base}/auth/callback?error=access_denied&error_description=Startup%20check%20cancelled`);
    // Existing callback errors stay on the callback's recovery form, not a
    // forced sign-in redirect. Check that form and cleaned URL unchanged.
    await page.locator('main input[type="email"]').first().waitFor();
    assert(!new URL(page.url()).searchParams.has('error_description'),'Callback did not clean its error parameters');
    results.push({width,publicAppDeferred:true,spaHandoff:true,historyBack:true,signin:true,callbackErrorHandled:true});
    await context.close();

    for(const pack of ['/demo','/demo/coliving']){
      const demo=await browser.newContext({viewport:{width,height:width===390?844:900}});
      const p=await demo.newPage();
      p.setDefaultTimeout(10000);
      p.on('pageerror',error=>errors.push(error.message));
      await p.goto(`${base}${pack}/messages`);
      await p.getByTestId('messages-inbox-shell').waitFor();
      if(await p.getByTestId('button-welcome-explore').isVisible())await p.getByTestId('button-welcome-explore').click();
      // The existing mobile route is deliberately list-first.
      if(width<1024)await p.locator('[data-tour="messages-list"] button[data-testid^="row-thread-"]').first().click();
      await p.waitForURL(/\/messages\/[^/?]+/);
      await p.getByTestId('input-composer').waitFor();
      const firstId=new URL(p.url()).pathname.split('/').at(-1);
      await p.evaluate(()=>{window.__stableInbox=document.querySelector('[data-tour="messages-list"]');});
      await p.getByTestId('input-composer').fill('Unsent startup check');
      if(width<1024)await p.getByTestId('button-back-inbox').click();
      const other=p.locator(`[data-tour="messages-list"] button[data-testid^="row-thread-"]:not([data-testid="row-thread-${firstId}"])`).first();
      await other.click();
      await p.getByTestId('input-composer').waitFor();
      assert.notEqual(new URL(p.url()).pathname.split('/').at(-1),firstId);
      assert(await p.evaluate(()=>window.__stableInbox===document.querySelector('[data-tour="messages-list"]')),'Inbox remounted on switch');
      if(width<1024)await p.getByTestId('button-back-inbox').click();
      await p.getByTestId(`row-thread-${firstId}`).click();
      await p.getByTestId('input-composer').waitFor();
      assert.equal(await p.getByTestId('input-composer').inputValue(),'Unsent startup check','Draft lost');
      assert(await p.evaluate(()=>window.__stableInbox===document.querySelector('[data-tour="messages-list"]')));
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      results.push({width,pack,threadOpened:true,mobileListFirst:width<1024,threadSwitch:true,listPersisted:true,draftPreserved:true});
      await demo.close();
    }
  }
  assert.deepEqual(errors,[]);
  await mkdir('generated-artifacts/startup-optimisation',{recursive:true});
  await writeFile('generated-artifacts/startup-optimisation/navigation.json',JSON.stringify({results,errors},null,2));
  console.log(JSON.stringify({results,errors},null,2));
}finally{await browser.close();}
