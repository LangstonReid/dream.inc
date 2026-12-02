import {chromium} from '../../src/server/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';

const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const errors=[];
try{
  for(const width of [1440,390]){
    const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
    page.on('pageerror',error=>errors.push(error.message));
    const sample=async path=>{
      await page.goto(`http://localhost:80${path}`);
      await page.locator('header').first().waitFor();
      await page.evaluate(()=>document.fonts.ready);
      return page.locator('header').first().evaluate(header=>({
        height:header.getBoundingClientRect().height,background:getComputedStyle(header).backgroundColor,
        items:[...header.querySelectorAll('[data-testid]')]
          .filter(el=>el.checkVisibility({checkVisibilityCSS:true}))
          .map(el=>{
            const style=getComputedStyle(el),rect=el.getBoundingClientRect();
            return{id:el.dataset.testid,text:el.textContent.trim(),
              x:rect.x,y:rect.y,width:rect.width,height:rect.height,
              color:style.color,background:style.backgroundColor,border:style.border,
              borderRadius:style.borderRadius,font:style.font,shadow:style.boxShadow};
          }),
      }));
    };
    const landing=await sample('/');
    const join=await sample('/join');
    assert.deepEqual(landing,join,`Headers differ at ${width}`);
    await page.goto('http://localhost:80/');
    await page.getByTestId('landing-nav').waitFor();
    if(width<1280){
      await page.getByTestId('button-menu').click();
      await page.getByTestId('link-mobile-product').click();
    }else await page.getByTestId('link-product').click();
    await page.waitForFunction(()=>Math.abs(document.querySelector('#how').getBoundingClientRect().top-88)<3);
    assert.equal(await page.locator('.lp-hero .lp-lead').evaluate(el=>getComputedStyle(el).color),'rgb(64, 55, 46)');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log(`${width}px: matching header, working Product link and unchanged hero colour.`);
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
