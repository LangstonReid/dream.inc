import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from '../../src/server/node_modules/playwright/index.mjs';

const out='generated-artifacts/landing-complete';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  await page.goto('http://localhost:80/');
  const hero=page.getByTestId('hero-loop');await hero.waitFor();
  await sleep(3000);
  assert.equal(await hero.getAttribute('data-running'),'true');
  await hero.hover();await sleep(300);
  const paused=await hero.getAttribute('data-phase');
  await sleep(1500);assert.equal(await hero.getAttribute('data-phase'),paused,'Hero changed while hovered');
  assert.equal(await hero.getAttribute('data-running'),'false');
  await page.mouse.move(2,2);await sleep(250);
  assert.equal(await hero.getAttribute('data-running'),'true');
  await page.getByTestId('section-statement').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await sleep(200);assert.equal(await hero.getAttribute('data-running'),'false');
  const offscreen=await hero.getAttribute('data-phase');await sleep(1000);
  assert.equal(await hero.getAttribute('data-phase'),offscreen,'Hero advanced offscreen');
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await sleep(200);
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await sleep(150);assert.equal(await hero.getAttribute('data-running'),'false','Hero runs in hidden tab');
  await page.evaluate(()=>{
    delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.getByTestId('section-final-cta').scrollIntoViewIfNeeded();
  const liveCanvas=page.getByTestId('canvas-constellation');await liveCanvas.waitFor();
  await sleep(200);
  assert.equal(await liveCanvas.getAttribute('data-mode'),'live');
  await page.emulateMedia({reducedMotion:'reduce'});await sleep(200);
  assert.equal(await liveCanvas.getAttribute('data-mode'),'static','Canvas ignored a motion preference change');
  assert.equal(await liveCanvas.getAttribute('data-running'),'false');
  await page.close();
  const contrast=[];
  for(const width of [1440,390]){
    const context=await browser.newContext({viewport:{width,height:width===390?844:900},
      reducedMotion:'reduce',isMobile:width===390,hasTouch:width===390});
    const page=await context.newPage();await page.goto('http://localhost:80/');
    for(let index=1;index<=5;index++){
      const step=page.getByTestId(`step-0${index}`);
      await step.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      const visual=page.getByTestId(`visual-step-0${index}`).locator('visible=true').first();
      await visual.waitFor();await sleep(100);
      const result=await visual.evaluate(el=>{
        const label=el.querySelector('.lp-tray__label'),layer=el.querySelector('.lp-vis__layer');
        const a=label.getBoundingClientRect(),b=layer.getBoundingClientRect();
        return{labelPresent:label.textContent.toLowerCase().includes('sample data'),noOverlap:a.bottom<=b.top+.5};
      });
      assert(result.labelPresent&&result.noOverlap,`Sample label covered at ${width}, step ${index}`);
    }
    // Inspect final, static text at several page positions, including decorative
    // product text. Gradients and in-flight animation are not scored.
    for(const selector of ['section-hero','section-statement','section-how','section-organizer','section-pricing','section-founders','section-final-cta']){
      const section=page.getByTestId(selector);
      await section.scrollIntoViewIfNeeded();await sleep(60);
      const failures=await section.evaluate(root=>{
        const rgb=value=>{const n=value.match(/[\d.]+/g)?.map(Number);return n?[n[0],n[1],n[2],n[3]??1]:[0,0,0,0];};
        const mix=(a,b)=>[0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3])).concat(1);
        const luminance=a=>a.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
        const failures=[],walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
        let node;
        while(node=walker.nextNode()){
          if(!node.textContent.trim())continue;
          const el=node.parentElement,box=el.getBoundingClientRect(),style=getComputedStyle(el);
          if(box.width<=2||box.height<=2||box.bottom<=0||box.top>=innerHeight||style.visibility!=='visible'||el.closest('.sr-only'))continue;
          const ancestors=[];let p=el,hidden=false;
          while(p){const s=getComputedStyle(p);if(s.display==='none'||Number(s.opacity)<.99)hidden=true;ancestors.unshift(p);p=p.parentElement;}
          if(hidden)continue;
          let background=[255,255,255,1],gradient=false;
          for(const ancestor of ancestors){const s=getComputedStyle(ancestor);if(s.backgroundImage!=='none')gradient=true;background=mix(rgb(s.backgroundColor),background);}
          if(gradient)continue;
          const foreground=mix(rgb(style.color),background);
          const a=luminance(foreground),b=luminance(background),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
          if(ratio<4.49)failures.push({text:node.textContent.trim().slice(0,70),class:el.className,ratio:Number(ratio.toFixed(2))});
        }
        return failures;
      });
      contrast.push(...failures.map(f=>({width,section:selector,...f})));
    }
    await page.getByTestId('section-final-cta').scrollIntoViewIfNeeded();
    const canvas=page.getByTestId('canvas-constellation');await canvas.waitFor();
    assert.equal(await canvas.getAttribute('data-mode'),'static');
    assert.equal(await canvas.getAttribute('data-running'),'false');
    await context.close();
  }
  await writeFile(`${out}/motion-a11y.json`,JSON.stringify({heroPausePassed:true,sampleLabelsPassed:true,contrastFailures:contrast},null,2));
  assert.deepEqual(contrast,[],'Contrast findings recorded in motion-a11y.json');
  console.log('Hero hover, offscreen and hidden-tab pause passed. Both sizes: static canvas, readable checked text and unobscured sample labels passed.');
}finally{await browser.close();}
