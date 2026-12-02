import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from '../../src/server/node_modules/playwright/index.mjs';

const out='generated-artifacts/landing-step-polish';
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const checks=[],errors=[];
async function settle(page){
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.waitForFunction(()=>{
    const section=document.querySelector('[data-testid="section-how"]');
    const rows=[...section.querySelectorAll('.lp-how__step')];
    const centres=rows.map(row=>{const r=row.getBoundingClientRect();return(r.top+r.bottom)/2;});
    const focus=innerHeight/2;
    let active=0;
    centres.forEach((centre,i)=>{if(Math.abs(centre-focus)<=Math.abs(centres[active]-focus))active=i;});
    return rows[active].dataset.active==='true'&&
      (section.dataset.layout!=='sticky'||section.querySelector('[data-testid="stage-how"]').dataset.activeStep===String(active+1));
  });
}
async function verify(page,label){
  await settle(page);
  const state=await page.evaluate(()=>{
    const section=document.querySelector('[data-testid="section-how"]');
    const rows=[...section.querySelectorAll('.lp-how__step')];
    const centres=rows.map(row=>{const r=row.getBoundingClientRect();return(r.top+r.bottom)/2;});
    const focus=innerHeight/2;
    let active=0;
    centres.forEach((centre,i)=>{if(Math.abs(centre-focus)<=Math.abs(centres[active]-focus))active=i;});
    const upper=centres.findIndex(centre=>centre>=focus);
    const progress=upper<0?1:upper===0?0:
      (upper-1+(focus-centres[upper-1])/(centres[upper]-centres[upper-1]))/(centres.length-1);
    const rail=section.querySelector('.lp-how__rail');
    const dots=rail?[...rail.querySelectorAll('button')]:[];
    const track=rail?.querySelector('.lp-how__railtrack').getBoundingClientRect();
    const dotCentres=dots.map(dot=>{const b=dot.getBoundingClientRect();return{x:b.x+b.width/2,y:b.y+b.height/2};});
    const fill=rail?.querySelector('.lp-how__railfill');
    return{active,progress,actualProgress:Number(section.dataset.progress),rail:!!rail,
      fill:fill?new DOMMatrixReadOnly(getComputedStyle(fill).transform).m22:null,
      dot:dots.findIndex(dot=>dot.getAttribute('aria-current')==='step'),
      dotCentres,track:track?{x:track.x+track.width/2,top:track.top,bottom:track.bottom}:null,
      screens:section.querySelectorAll('[data-testid="stage-how"] [data-testid^="visual-step-"]').length,
      bars:section.querySelectorAll('.lp-how__mbar span[data-on="true"]').length};
  });
  assert(Math.abs(state.progress-state.actualProgress)<0.00002,`${label}: model drift`);
  if(state.rail){
    assert.equal(state.dot,state.active,`${label}: wrong dot`);
    assert.equal(state.screens,1,`${label}: blank or doubled screen`);
    assert(Math.abs(state.progress-state.fill)<0.00002,`${label}: fill lag`);
    assert(Math.abs(state.track.top-state.dotCentres[0].y)<1,`${label}: track start misaligned`);
    assert(Math.abs(state.track.bottom-state.dotCentres.at(-1).y)<1,`${label}: track end misaligned`);
    assert(state.dotCentres.every(dot=>Math.abs(dot.x-state.track.x)<1),`${label}: horizontal rail drift`);
  }else assert.equal(state.bars,state.active+1,`${label}: mobile progress disagrees`);
  checks.push({label,active:state.active+1,progress:state.progress});
}
try{
  for(const reduced of [false,true]){
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:reduced?'reduce':'no-preference'});
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto('http://localhost:80/');
    await page.getByTestId('section-how').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    await page.getByTestId('visual-step-01').waitFor({state:'attached'});
    assert.equal((await page.locator('.lp-final h2').innerText()).replace(/\s+/g,' ').trim(),
      'Match the dreamers and givers already in your room.');
    if(!reduced){
      await page.waitForTimeout(1500);
      assert.equal(await page.locator('.lp-inv__copy').getAttribute('data-copied'),'false','Off-screen demo ran early');
    }
    for(const i of [1,2,3,4,5,4,3,2,1,5,2,4,1]){
      await page.getByTestId(`step-0${i}`).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await verify(page,`${reduced?'static':'motion'}-jump-${i}`);
    }
    for(const i of [3,5,1]){
      await page.getByTestId(`button-how-dot-${i}`).click();
      await page.waitForFunction(index=>{
        const b=document.querySelector(`[data-testid="step-0${index}"]`).getBoundingClientRect();
        return Math.abs((b.top+b.bottom)/2-innerHeight/2)<2;
      },i,{timeout:5000});
      await verify(page,`${reduced?'static':'motion'}-dot-${i}`);
    }
    await page.getByTestId('button-how-dot-3').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>{
      const b=document.querySelector('[data-testid="step-03"]').getBoundingClientRect();
      return Math.abs((b.top+b.bottom)/2-innerHeight/2)<2;
    },null,{timeout:5000});
    await verify(page,`${reduced?'static':'motion'}-keyboard`);
    for(const width of [1024,768,390,1440]){
      await page.setViewportSize({width,height:width<1024?844:900});
      await page.waitForFunction(w=>document.querySelector('[data-testid="section-how"]').dataset.layout===(w>=1024?'sticky':'stacked'),width);
      await page.getByTestId('step-03').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await verify(page,`${reduced?'static':'motion'}-resize-${width}`);
    }
    if(!reduced){
      await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
      await settle(page);
      await page.getByTestId('step-01').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await page.waitForFunction(()=>document.querySelector('.lp-inv__copy')?.dataset.copied==='true');
      await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
      await settle(page);
      await page.getByTestId('step-01').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await page.waitForFunction(()=>document.querySelector('.lp-inv__copy')?.dataset.copied==='false');
      checks.push({label:'desktop-demo-replayed-on-entry',passed:true});
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);
  await mkdir(out,{recursive:true});
  await writeFile(`${out}/scroll-report.json`,JSON.stringify({checks,errors},null,2));
  console.log(JSON.stringify({checksPassed:checks.length,errors},null,2));
}finally{await browser.close();}
