// Every request is read-only and all fixtures remain inside isolated browser storage.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../../src/server/package.json',import.meta.url))('playwright');
const origin=process.env.DEMO_TEST_ORIGIN??'http://127.0.0.1:80',root='/demo/coliving';
const out='generated-artifacts/guide-attachment';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const results=[],errors=[],blocked=[];
const sizes=[{width:1512,height:789},{width:1280,height:720},{width:375,height:812}]
  .filter(size=>!process.env.DEMO_ATTACHMENT_WIDTH||size.width===Number(process.env.DEMO_ATTACHMENT_WIDTH));
async function gap(page){
  return page.evaluate(()=>{
    const path=document.querySelector('.gp-arrow-inner path'),bubble=document.querySelector('[data-testid="guide-pointer-bubble"]');
    if(!path||!bubble)return {distance:Infinity};
    // Actual SVG tip after CSS rotation, travel, and idle bob, not a synthetic layout marker.
    const tip=new DOMPoint(2,9).matrixTransform(path.getScreenCTM()),r=bubble.getBoundingClientRect();
    const dx=Math.max(r.left-tip.x,0,tip.x-r.right),dy=Math.max(r.top-tip.y,0,tip.y-r.bottom);
    const inside=dx===0&&dy===0;
    return {distance:inside?Math.min(tip.x-r.left,r.right-tip.x,tip.y-r.top,r.bottom-tip.y):Math.hypot(dx,dy),
      inside,tip:{x:tip.x,y:tip.y},bubble:{x:r.x,y:r.y,width:r.width,height:r.height},
      width:innerWidth,height:innerHeight,
      connectors:document.querySelectorAll('.gp-connector,[data-guide-connector]').length,
      padding:document.querySelector('[data-tour="guide-intro-reason"]')?.style.marginBottom??'',
      pagePadding:document.body.style.paddingBottom};
  });
}
async function settled(p){
  await p.waitForFunction(()=>document.querySelector('[data-testid="guide-pointer-layer"]')?.dataset.phase==='settled'&&document.querySelector('[data-testid="guide-pointer-bubble"]')?.dataset.ready==='true');
  await p.waitForTimeout(65);
}
async function verify(p,label){
  await settled(p);
  const g=await gap(p);
  assert(g.distance<=24,`${label}: bubble edge ${g.distance.toFixed(2)}px from actual pointer tip`);
  assert(!g.inside,`${label}: pointer tip buried inside the bubble`);
  assert.equal(g.connectors,0,`${label}: detached connector`);
  assert.equal(g.padding,'',`${label}: temporary reason space`);
  assert.equal(g.pagePadding,'',`${label}: temporary page space`);
  assert(g.bubble.x>=0&&g.bubble.y>=0&&g.bubble.x+g.bubble.width<=g.width+1&&g.bubble.y+g.bubble.height<=g.height+1,`${label}: bubble outside viewport`);
  assert(await p.getByTestId('guide-pointer-next').isVisible(),`${label}: navigation missing`);
  results.push({label,...g});
  console.log(`PASS ${label}: ${g.distance.toFixed(2)}px`);
}
async function question(p,id,label){
  await p.getByTestId('button-role-toggle').click();
  await p.getByTestId(`show-me-${id}`).click();
  await verify(p,label);
}
try{
  for(const viewport of sizes){
    const ctx=await browser.newContext({viewport,reducedMotion:'reduce'});
    ctx.setDefaultTimeout(12000);
    await ctx.route('**/*',route=>{
      const req=route.request(),u=new URL(req.url());
      if(!['GET','HEAD'].includes(req.method())||/supabase\.|resend\./.test(u.hostname)||u.pathname.startsWith('/api/')){
        blocked.push(`${req.method()} ${u.pathname}`);return route.abort();
      }
      return route.continue();
    });
    ctx.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});});
    for(const role of ['organizer','attendee']){
      const p=await ctx.newPage();
      await p.goto(origin+root+(role==='organizer'?'/org/events/e1?tab=people':'/matches'));
      if(role==='organizer')await p.getByTestId('button-welcome-explore').click();
      await p.getByTestId('button-role-toggle').click();
      await p.getByTestId('button-restart-tour').click();
      await p.getByTestId(`button-welcome-${role}`).click();
      const reached=new Set();
      for(let turn=0;turn<24;turn++){
        await p.waitForFunction(()=>document.querySelector('[data-testid="guide-closing-card"]')||document.querySelector('[data-testid="guide-pointer-layer"]')?.dataset.phase==='settled');
        if(await p.getByTestId('guide-closing-card').count())break;
        const number=(await p.getByTestId('guide-pointer-count').textContent()).trim();
        const heading=await p.getByTestId('guide-pointer-title').textContent();
        await verify(p,`${viewport.width}x${viewport.height} ${role} tour ${number} ${heading}`);
        reached.add(Number.parseInt(number));
        await p.getByTestId('guide-pointer-next').click();
      }
      assert.equal(reached.size,role==='organizer'?7:6,`${role}: not every guided step visited`);
      await p.getByTestId('button-tour-finish').click();
      const ids=await p.evaluate(async role=>(await import('/src/components/demo/coliving-guide-data.ts')).colivingGuideQuestions(role,{}).map(q=>q.id),role);
      for(const id of ids){
        await question(p,id,`${viewport.width}x${viewport.height} ${role} answer ${id}`);
        await p.keyboard.press('Escape');
      }
      if(role==='attendee'){
        if(viewport.width<1024){
          await p.getByTestId('button-mobile-events').click();
          await p.locator('#mobile-events').getByText('Linden Alumni',{exact:true}).click();
        }else await p.getByTestId('select-demo-community').selectOption('e3');
        await p.waitForTimeout(100);
        await question(p,'why',`${viewport.width}x${viewport.height} Linden Alumni answer why`);
        const reason=p.locator('[data-tour="guide-intro-reason"]');
        const card=reason.locator('xpath=..');
        assert(await card.getByText('Your Dream',{exact:true}).isVisible());
        assert(await card.getByText("Owen’s Give",{exact:true}).isVisible());
        const before=await card.boundingBox();
        await p.screenshot({path:`${out}/alumni-why-${viewport.width}.png`});
        // The assertion itself must catch the original regression if a bubble is displaced.
        const old=await p.getByTestId('guide-pointer-bubble').evaluate(e=>{const old=e.style.transform;e.style.transform='translate(-1000px,-1000px)';return old;});
        assert((await gap(p)).distance>24,'Attachment guard did not detect a detached bubble');
        await p.getByTestId('guide-pointer-bubble').evaluate((e,old)=>{e.style.transform=old;},old);
        await p.keyboard.press('Escape');
        const after=await card.boundingBox();
        assert(Math.abs(before.height-after.height)<1,'Opening guidance changed the real introduction card height');
        if(viewport.width===1512){
          await question(p,'why','1512x789 Linden Alumni idle-motion attachment');
          await p.emulateMedia({reducedMotion:'no-preference'});
          for(let frame=0;frame<24;frame++){assert((await gap(p)).distance<=24,'Idle bob detached the bubble');await p.waitForTimeout(80);}
          await p.keyboard.press('Escape');
        }
      }
      await p.close();
    }
    await ctx.close();
  }
  assert.equal(errors.length,0,errors.join('\n'));
  assert.equal(blocked.length,0,blocked.join('\n'));
  await writeFile(`${out}/report-${sizes.map(s=>s.width).join('-')}.json`,JSON.stringify({viewports:sizes,results,errors,blocked,maxDistance:Math.max(...results.map(r=>r.distance))},null,2));
  console.log(`Passed ${results.length} attached tour states and answers at ${sizes.map(s=>`${s.width}x${s.height}`).join(', ')}. No browser errors or production mutations.`);
}finally{await browser.close();}
