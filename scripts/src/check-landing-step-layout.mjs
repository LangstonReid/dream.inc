import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from '../../src/server/node_modules/playwright/index.mjs';

const out='generated-artifacts/landing-step-polish';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const layouts=[],states=[],errors=[];
const onlyScene=Number(process.argv.find(arg=>arg.startsWith('--scene='))?.split('=')[1])||0;
const viewports=[{width:1440,height:900},{width:1280,height:720},{width:1024,height:768},
  {width:768,height:1024},{width:390,height:844},{width:375,height:812}];
try{
  for(const viewport of viewports){
    const page=await browser.newPage({viewport,reducedMotion:'reduce'});
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto('http://localhost:80/');
    await page.getByTestId('section-how').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const visualWidths=[];
    for(let i=1;i<=5;i++){
      if(onlyScene&&i!==onlyScene)continue;
      const n=String(i).padStart(2,'0');
      await page.getByTestId(`step-${n}`).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await page.waitForFunction(index=>document.querySelector(`[data-testid="step-0${index}"]`)?.dataset.active==='true',i);
      const visual=page.getByTestId(`visual-step-${n}`);
      await visual.waitFor();
      const box=await visual.boundingBox();
      visualWidths[i-1]=box.width;
      const sample=await visual.locator('.lp-tray__label').boundingBox();
      const card=await visual.locator(':scope > :not(.sr-only):not(.lp-tray__label)').first().boundingBox();
      assert(sample.y+sample.height<=card.y+2,`Sample label overlaps: ${viewport.width}/${i}`);
      if(viewport.width>=1024){
        assert(box.y>=70&&box.y+box.height<=viewport.height-8,`Stage outside viewport: ${viewport.width}/${i} ${JSON.stringify(box)}`);
      }
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Page overflow at ${viewport.width}/${i}`);
      layouts.push({viewport,step:i,box});
      await page.screenshot({path:`${out}/after-${viewport.width}-${n}.jpg`,quality:85});
    }
    const widths=visualWidths;
    await page.emulateMedia({reducedMotion:'no-preference'});
    // Use the real exported components and CSS in an isolated browser-only
    // harness, so every phase can be checked without waiting for every timer.
    await page.evaluate(async widths=>{
      const resources=performance.getEntriesByType('resource').map(entry=>entry.name);
      const reactUrl=resources.find(url=>/\/react\.js\?/.test(url));
      const domUrl=resources.find(url=>/\/react-dom_client\.js\?/.test(url));
      if(!reactUrl||!domUrl)throw Error('Observed React module URLs missing');
      const react=await import(reactUrl),dom=await import(domUrl);
      const modules=await Promise.all(['InviteVisual','PhoneEntry','MatchReveal','ApproveQueue','ReportVisual']
        .map(file=>import(`/src/visuals/landing/${file}.tsx`)));
      const config=await import('/src/content/landing.ts');
      document.getElementById('root').style.display='none';
      const host=document.createElement('div');
      host.className='lp';
      host.style.cssText='padding:20px;min-height:100vh;display:flex;justify-content:center;align-items:flex-start';
      document.body.append(host);
      window.__stepHarness={root:(dom.createRoot??dom.default.createRoot)(host),element:react.createElement??react.default.createElement,
        modules,host,widths,answerLength:config.ONBOARDING_VISUAL.answer.length};
    },widths);
    for(let scene=0;scene<5;scene++){
      if(onlyScene&&scene+1!==onlyScene)continue;
      const count=[6,7,5,11,6][scene],heights=[];
      for(let state=0;state<count;state++){
        await page.evaluate(({scene,state})=>{
          const h=window.__stepHarness;
          const names=['InviteVisual','PhoneEntry','MatchReveal','ApproveQueue','ReportVisual'];
          const phone=[{typed:0,done:false,caret:true},{typed:30,done:false,caret:true},
            {typed:41,done:false,caret:false},{typed:42,done:false,caret:true},
            {typed:h.answerLength,done:false,caret:true},{typed:h.answerLength,done:true,caret:true},
            {typed:h.answerLength,done:true,caret:false}];
          const props=scene===1?phone[state]:{phase:state,animate:false};
          h.root.render(h.element('div',{className:'lp-stepvis',style:{width:h.widths[scene]}},
            h.element(h.modules[scene][names[scene]],props)));
        },{scene,state});
        await page.waitForTimeout(80);
        const inspection=await page.locator('body > .lp').evaluate(host=>{
          const root=host.querySelector('.lp-vis'),box=root.getBoundingClientRect(),text=[];
          const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
          while(walker.nextNode()){
            const node=walker.currentNode,el=node.parentElement;
            if(!node.textContent.trim()||el.closest('.sr-only,svg')||
              !el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))continue;
            const range=document.createRange();range.selectNodeContents(node);
            for(const rect of range.getClientRects())if(rect.width>1&&rect.height>1)
              text.push({label:node.textContent.trim().slice(0,65),left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom});
          }
          const overlaps=[];
          for(let i=0;i<text.length;i++)for(let j=i+1;j<text.length;j++){
            const a=text[i],b=text[j];
            if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&
              Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>3)overlaps.push([a.label,b.label]);
          }
          return{height:box.height,textRects:text.length,overlaps,
            clipped:text.filter(rect=>rect.left<box.left-2||rect.right>box.right+2||rect.top<box.top-2||rect.bottom>box.bottom+2)};
        });
        assert(inspection.textRects>=5,`No meaningful text inspection at ${viewport.width}/${scene+1}/${state}`);
        states.push({width:viewport.width,scene:scene+1,state,...inspection});
        heights.push(inspection.height);
        if(state===count-1)await page.locator('body > .lp').screenshot({path:`${out}/screen-${viewport.width}-${scene+1}.jpg`,quality:85});
      }
      const shift=Math.max(...heights)-Math.min(...heights);
      if(shift>3)states.push({width:viewport.width,scene:scene+1,layoutShift:shift});
    }
    await page.close();
  }
  const findings=states.filter(state=>state.overlaps?.length||state.clipped?.length||state.layoutShift>3);
  await writeFile(`${out}/layout-report${onlyScene?`-scene-${onlyScene}`:''}.json`,JSON.stringify({layouts,states,findings,errors},null,2));
  console.log(JSON.stringify({layoutsChecked:layouts.length,statesChecked:states.filter(state=>state.state!==undefined).length,findings,errors},null,2));
  assert.deepEqual(errors,[]);
  assert.deepEqual(findings,[],'Step layout findings remain');
}finally{await browser.close();}
