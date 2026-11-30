import {chromium} from '../../src/server/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';

const origin='http://localhost:80',out='generated-artifacts/messages-inbox';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const results=[],errors=[],blocked=[];
const rgba=s=>(s.match(/[\d.]+/g)??[]).slice(0,3).map(Number);
const luminance=rgb=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
const contrast=(fg,bg)=>{const [a,b]=[luminance(rgba(fg)),luminance(rgba(bg))].sort((x,y)=>y-x);return(a+.05)/(b+.05);};
try{
  for(const pack of ['/demo','/demo/coliving'])for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
    const mobile=viewport.width<1024,label=`${pack} ${viewport.width}x${viewport.height}`;
    const context=await browser.newContext({viewport});
    await context.route('**/*',route=>{
      const request=route.request(),url=new URL(request.url());
      if(!['GET','HEAD'].includes(request.method())||url.pathname.startsWith('/api/')||/supabase\.|resend\./.test(url.hostname)){
        blocked.push(`${request.method()} ${url.pathname}`);return route.abort();
      }
      return route.continue();
    });
    await context.addInitScript(()=>{
      window.__inboxFocused=false;
      Object.defineProperty(document,'hasFocus',{value:()=>window.__inboxFocused,configurable:true});
      localStorage.setItem('dream-demo-welcome-coliving','1');
    });
    const p=await context.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await p.goto(`${origin}${pack}/messages`);
    if(await p.getByTestId('demo-welcome').count())await p.getByTestId('button-welcome-explore').click();
    const rows=p.locator('.mi-row');
    await rows.first().waitFor();
    assert(await rows.count()>=2,`${label}: need existing conversations`);
    const firstId=(await rows.first().getAttribute('data-testid')).replace('row-thread-','');
    const secondId=(await rows.nth(1).getAttribute('data-testid')).replace('row-thread-','');
    const unreadBefore=await p.locator('.mi-row[data-unread="true"]').count();
    assert(unreadBefore>0,`${label}: arrival unread dots`);
    assert(await p.getByTestId(mobile?'tab-messages':'nav-messages').locator('.rounded-full').count()>0,`${label}: arrival sidebar unread badge`);
    await rows.first().focus();
    await p.keyboard.press('ArrowDown');
    assert(await rows.nth(1).evaluate(el=>el===document.activeElement),`${label}: ArrowDown row focus`);
    await p.keyboard.press('ArrowUp');
    assert(await rows.first().evaluate(el=>el===document.activeElement),`${label}: ArrowUp row focus`);
    await p.evaluate(()=>{
      window.__inboxNodes={shell:document.querySelector('[data-testid="messages-portal-shell"]'),list:document.querySelector('[data-testid="messages-list-scroll"]')};
    });
    const retained=async()=>assert(await p.evaluate(()=>window.__inboxNodes.shell===document.querySelector('[data-testid="messages-portal-shell"]')&&window.__inboxNodes.list===document.querySelector('[data-testid="messages-list-scroll"]')),`${label}: shell or list remounted`);
    if(mobile){
      assert(new URL(p.url()).pathname.endsWith('/messages'),`${label}: mobile starts with list`);
      assert(await p.locator('[data-tour="messages-list"]').isVisible());
      await rows.first().click();
    }else{
      await p.waitForURL(new RegExp(`/messages/[^/]+$`));
      assert.equal(await p.evaluate(()=>history.state.idx),0,`${label}: default redirect must replace history`);
      if(pack==='/demo')assert((await p.getByTestId('text-thread-name').textContent()).includes('Jonah Feld'),`${label}: default is Jonah Feld`);
      assert.equal(Math.round((await p.locator('.mi-list').boundingBox()).width),340);
      assert.equal(await p.locator('.mi-row[data-unread="true"]').count(),unreadBefore,`${label}: auto-open must not clear unread`);
      await p.evaluate(()=>{window.__inboxFocused=true;window.dispatchEvent(new Event('focus'));});
      await p.waitForTimeout(500);
      assert.equal(await p.locator('.mi-row[data-unread="true"]').count(),unreadBefore,`${label}: read too early`);
      await p.waitForTimeout(1700);
      assert.equal(await p.locator('.mi-row[data-unread="true"]').count(),unreadBefore-1,`${label}: delayed read missing`);
    }
    await p.getByTestId('input-composer').waitFor();
    const idA=new URL(p.url()).pathname.split('/').at(-1);
    assert.equal(await p.locator('[data-tour="messages-privacy"]').count(),1);
    assert.equal(await p.locator('[data-tour="messages-composer"]').count(),1);
    assert.equal(await p.locator('[data-tour="messages-thread"]').count(),1);
    assert((await p.getByTestId('messages-privacy').textContent()).startsWith('Private. Only you and '));
    assert((await p.getByTestId('input-composer').getAttribute('placeholder')).startsWith('Message '));
    const rect=await p.getByTestId('messages-composer').boundingBox();
    assert(rect.y>=0&&rect.y+rect.height<=viewport.height+1,`${label}: pinned composer outside viewport`);
    if(mobile){
      assert.equal(await p.locator('.cg-guide:visible').count(),0,`${label}: Show me overlaps mobile composer`);
      assert((await p.getByTestId('button-back-inbox').boundingBox()).height>=44);
    }
    const colors=await p.evaluate(()=>[...document.querySelectorAll('.mi-sub,.mi-preview,.mi-time,.mt-privacy,.mt-match')].filter(el=>el.getClientRects().length).map(el=>{
      let bg=el;while(bg&&getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)')bg=bg.parentElement;
      return{fg:getComputedStyle(el).color,bg:bg?getComputedStyle(bg).backgroundColor:'rgb(255,255,255)'};
    }));
    for(const c of colors)assert(contrast(c.fg,c.bg)>=4.5,`${label}: muted contrast ${contrast(c.fg,c.bg).toFixed(2)}`);
    await p.getByTestId('input-composer').fill('Keep this draft');
    let savedScroll=0;
    if(mobile)await p.getByTestId('button-back-inbox').click();
    savedScroll=await p.getByTestId('messages-list-scroll').evaluate(el=>{el.scrollTop=Math.min(30,el.scrollHeight-el.clientHeight);return el.scrollTop;});
    await p.getByTestId(`row-thread-${secondId===idA?firstId:secondId}`).click();
    await retained();
    if(!mobile)assert.equal(await p.getByTestId('messages-list-scroll').evaluate(el=>el.scrollTop),savedScroll,`${label}: list scroll moved`);
    await p.getByTestId('input-composer').fill('A different draft');
    await p.goBack();
    if(mobile){
      assert(new URL(p.url()).pathname.endsWith('/messages'),`${label}: Back restores list`);
      await p.getByTestId(`row-thread-${idA}`).click();
    }
    await p.getByTestId('input-composer').waitFor();
    assert.equal(await p.getByTestId('input-composer').inputValue(),'Keep this draft',`${label}: per-thread draft lost`);
    await retained();
    await p.getByTestId('input-composer').fill('Line one');
    await p.getByTestId('input-composer').press('Shift+Enter');
    await p.getByTestId('input-composer').press('L');
    assert((await p.getByTestId('input-composer').inputValue()).includes('\n'),`${label}: Shift+Enter`);
    const count=await p.locator('[role="log"] [data-testid^="message-"]').count();
    await p.getByTestId('input-composer').press('Enter');
    await p.waitForFunction(n=>document.querySelectorAll('[role="log"] [data-testid^="message-"]').length===n+1,count);
    assert.equal(await p.getByTestId('input-composer').inputValue(),'');
    const atBottom=await p.getByTestId('pane-messages').evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight<3);
    assert(atBottom,`${label}: stream did not scroll to newest`);
    await p.screenshot({path:`${out}/${pack.endsWith('coliving')?'coliving':'default'}-${viewport.width}.png`});
    await p.goto(`${origin}${pack}/messages/${secondId}`);
    await p.getByTestId('input-composer').waitFor();
    assert.equal(new URL(p.url()).pathname,`${pack}/messages/${secondId}`,`${label}: deep link overwritten`);
    if(mobile)assert(await p.locator('[data-tour="messages-thread"]').isVisible());
    results.push({pack,viewport,defaultReplace:!mobile,mobileListFirst:mobile,drafts:true,retainedShell:true,retainedList:true,deepLink:true,contrast:true,send:true});
    console.log('PASS',label,'routing, stable DOM, drafts, unread, keyboard, send, privacy, contrast');
    await context.close();
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(blocked,[]);
  await writeFile(`${out}/report.json`,JSON.stringify({results,errors,blocked},null,2));
}catch(error){
  for(const context of browser.contexts())for(const page of context.pages())await page.screenshot({path:`${out}/failure.png`}).catch(()=>{});
  await writeFile(`${out}/failure.json`,JSON.stringify({error:String(error),results,errors,blocked},null,2));
  throw error;
}finally{await browser.close();}
