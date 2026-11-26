// Fictional, browser-local guide regression. Every mutation/remote-service request is blocked.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const require=createRequire(new URL('../../src/server/package.json',import.meta.url));
const {chromium}=require('playwright');
const origin=process.env.DEMO_TEST_ORIGIN??'http://127.0.0.1:80';
const root='/demo/coliving',out='generated-artifacts/coliving-guide';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const checks=[],errors=[],forbidden=[],failures=[];
function check(name,ok){if(ok){checks.push(name);console.log(`PASS ${name}`);}else{failures.push(name);console.error(`FAIL ${name}`);}}
async function context(width=1440,motion='reduce'){
  const c=await browser.newContext({viewport:{width,height:width===1440?789:812},reducedMotion:motion});
  c.setDefaultTimeout(12000);
  await c.route('**/*',r=>{
    const req=r.request(),url=new URL(req.url());
    if(!['GET','HEAD'].includes(req.method())||/supabase\.|resend\./.test(url.hostname)||url.pathname.startsWith('/api/')){
      forbidden.push(`${req.method()} ${url.pathname}`);return r.abort();
    }return r.continue();
  });
  c.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});});
  return c;
}
async function settled(p){
  await p.waitForFunction(()=>document.querySelector('[data-testid="guide-pointer-layer"]')?.getAttribute('data-phase')==='settled');
  await p.getByTestId('guide-pointer-next').waitFor({state:'visible'});
  await p.waitForTimeout(180);
}
async function count(p,n){await p.waitForFunction(n=>document.querySelector('[data-testid="guide-pointer-count"]')?.textContent?.includes(n),n);await settled(p);}
async function next(p){await p.getByTestId('guide-pointer-next').click();}
async function show(p,id){await p.getByTestId('button-role-toggle').click();await p.getByTestId(`show-me-${id}`).click();await settled(p);}
async function title(p,s){await p.waitForFunction(s=>document.querySelector('[data-testid="guide-pointer-title"]')?.textContent===s,s);await settled(p);}
const overlaps=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
async function placement(p,selector,label){
  const bubble=await p.getByTestId('guide-pointer-bubble').boundingBox();
  const target=await p.locator(selector).first().boundingBox(),vp=p.viewportSize();
  check(`${label}: bubble inside screen`,bubble.x>=0&&bubble.y>=0&&bubble.x+bubble.width<=vp.width+1&&bubble.y+bubble.height<=vp.height+1);
  check(`${label}: target visible outside bubble`,!overlaps(bubble,target)&&target.y>=0&&target.y<vp.height);
  check(`${label}: no horizontal overflow`,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(vp.width>=768){
    const protectedControls=await p.locator(selector).first().evaluate(el=>{
      const group=el.closest('[data-guide-protect]');
      return group?[...group.querySelectorAll('button,a,input,[role="button"]')].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};}):[];
    });
    check(`${label}: sibling controls unobstructed`,protectedControls.every(r=>!overlaps(bubble,r)));
    const arrow=await p.getByTestId('guide-pointer-arrow').boundingBox();
    check(`${label}: pointer is 24px`,Math.abs(arrow.width-24)<1&&Math.abs(arrow.height-24)<1);
  }else check(`${label}: bottom sheet replaces arrow`,!await p.getByTestId('guide-pointer-arrow').count()&&await p.locator('.gp-sheet').count()===1);
  await p.screenshot({path:`${out}/${label}.png`});
}
async function clearCard(p,selector,label){
  const result=await p.locator(selector).first().evaluate(async el=>{
    const {collectOccupancy,readViewport,overlapArea}=await import('/src/components/demo/guide-pointer-geometry.ts');
    const card=el.closest('[data-guide-card]')??el.parentElement.closest('.card,section,form,fieldset');
    const b=document.querySelector('[data-testid="guide-pointer-bubble"]').getBoundingClientRect();
    const c=card?.getBoundingClientRect();
    const arrow=document.querySelector('[data-testid="guide-pointer-arrow"]').getBoundingClientRect();
    const x=arrow.x+arrow.width/2,y=arrow.y+arrow.height/2;
    const distance=Math.hypot(x-Math.max(b.left,Math.min(b.right,x)),y-Math.max(b.top,Math.min(b.bottom,y)));
    const occ=collectOccupancy(el,readViewport()),rect={left:b.left,top:b.top,width:b.width,height:b.height};
    const textClear=occ.text.every(r=>overlapArea(rect,r)<0.1);
    const path=document.querySelector('[data-testid="guide-pointer-connector"] path');
    const controls=[...document.querySelectorAll('button,a[href],input,textarea,select,[role="button"]')].filter(e=>!e.closest('.gp-layer')&&e.getClientRects().length).map(e=>e.getBoundingClientRect());
    let crosses=false;
    if(path){const length=path.getTotalLength();for(let at=0;at<=length;at+=1){const pt=path.getPointAtLength(at);if(controls.some(r=>pt.x>=r.left-1&&pt.x<=r.right+1&&pt.y>=r.top-1&&pt.y<=r.bottom+1)){crosses=true;break;}}}
    return {clearCard:!c||!(b.left<c.right&&b.right>c.left&&b.top<c.bottom&&b.bottom>c.top),distance,textClear,crosses};
  });
  check(`${label}: bubble uses a clear card edge or nearby empty space`,result.clearCard||result.distance<=235&&result.textClear);
  check(`${label}: connector never crosses a button or control`,!result.crosses);
  check(`${label}: programmatic title focus has no box`,await p.getByTestId('guide-pointer-title').evaluate(el=>{const s=getComputedStyle(el);return s.outlineStyle==='none'&&s.boxShadow==='none';}));
  if(await p.getByTestId('guide-pointer-bubble').getAttribute('data-detached')==='true')check(`${label}: distant bubble has a connecting tail`,await p.getByTestId('guide-pointer-connector').count()===1);
}
async function sidebarClear(p,label){
  const result=await p.evaluate(()=>{
    const pill=document.querySelector('.cg-guide .demo-guide-toggle').getBoundingClientRect();
    const sidebars=[...document.querySelectorAll('[data-guide-sidebar]')];
    return {padding:sidebars.every(s=>parseFloat(getComputedStyle(s).paddingBottom)>=innerHeight-pill.top+15),
      clear:sidebars.filter(s=>s.getClientRects().length).every(s=>[...s.querySelectorAll('a,button')].filter(e=>e.getClientRects().length).every(e=>{const r=e.getBoundingClientRect();return !(r.left<pill.right&&r.right>pill.left&&r.top<pill.bottom&&r.bottom>pill.top);})),count:sidebars.length};
  });
  check(`${label}: both sidebar padding and pill clearance are reserved`,result.count>0&&result.padding&&result.clear);
}
try{
  const desktop=await context(),p=await desktop.newPage();
  await p.goto(origin+root+'/org/events/e1?tab=people');
  await p.getByTestId('button-welcome-organizer').click();await count(p,'1 of 8');
  await sidebarClear(p,'Desktop community team');
  check('Coliving has no corner tour card or flag',!await p.getByTestId('demo-tour-card').count()&&!p.url().includes('pointer='));
  const data=await p.evaluate(async()=>{
    const d=await import('/src/components/demo/coliving-guide-data.ts');
    return ['organizer','attendee'].map(r=>({role:r,steps:d.colivingGuideSteps(r,{}),questions:d.colivingGuideQuestions(r,{})}));
  });
  check('Tour lengths and question counts',data[0].steps.length===8&&data[1].steps.length===7&&data.every(d=>d.questions.length>=8&&d.questions.length<=10));
  check('All guide sentences are at most 18 words',data.every(d=>[...d.steps,...d.questions].every(s=>s.sentence.split(/\s+/).length<=18)));
  check('Guide copy is plain and targets semantic hooks',data.every(d=>[...d.steps,...d.questions].every(s=>!/[—]|\b(?:AI|algorithm|model|generated)\b/.test(s.title+s.sentence)&&(s.closing||s.target.includes('[data-tour=')))));
  check('Every question has two valid related questions',data.every(d=>d.questions.every(q=>q.related.length===2&&q.related.every(id=>d.questions.some(x=>x.id===id)))));
  await next(p);await count(p,'2 of 8');await next(p);await count(p,'3 of 8');
  await placement(p,'[data-tour="waiting-suggestion-accept"]','desktop-review');
  const first=p.locator('[data-tour="guide-match-row"]').first(),id=await first.getAttribute('data-guide-match-id'),before=await first.boundingBox();
  await next(p);await title(p,'Accepted');
  const after=await p.locator(`[data-tour="guide-match-row"][data-guide-match-id="${id}"]`).boundingBox();
  check('Accepted result stays first and in place',await p.locator('[data-tour="guide-match-row"]').first().getAttribute('data-guide-match-id')===id&&Math.abs(after.y-before.y)<2);
  check('Accepted row visibly confirms result',(await p.locator(`[data-tour="guide-accepted-result"][data-guide-match-id="${id}"]`).innerText())==='Accepted');
  await next(p);await count(p,'4 of 8');await placement(p,'[data-tour="guide-supply-demand"]','desktop-wanted');
  await clearCard(p,'[data-tour="guide-supply-demand"]','desktop-wanted');
  check('Needs step points to question two with the real career gap',await p.locator('[data-tour="guide-supply-demand"]').evaluate(el=>el.closest('[data-testid="card-q2"]')!==null)&&(await p.getByTestId('guide-pointer-body').textContent()).includes('wanted by 8 residents and offered by 1')&&await p.locator('[aria-label="Career introductions: 8 wanted, 1 offered"]').count()===1);
  await next(p);await count(p,'5 of 8');await placement(p,'[data-tour="guide-offered"]','desktop-offered');await clearCard(p,'[data-tour="guide-offered"]','desktop-offered');
  await next(p);await count(p,'6 of 8');await next(p);await count(p,'7 of 8');await next(p);
  await p.getByTestId('guide-closing-card').waitFor();
  check('Community closing invites a colleague to try it',await p.getByTestId('guide-closing-share').textContent()==='Send this to a colleague so they can try it too.');
  check('Closing card is centred with pilot and copy link',await p.getByTestId('guide-closing-card').evaluate(el=>{const r=el.getBoundingClientRect();return Math.abs(r.x+r.width/2-innerWidth/2)<2;})&&await p.getByTestId('button-copy-demo-link-organizer').count()===1);
  await p.getByTestId('button-tour-switch').click();await count(p,'1 of 7');
  await placement(p,'[data-tour="guide-invite"]','desktop-invite');await clearCard(p,'[data-tour="guide-invite"]','desktop-invite');
  await next(p);await count(p,'2 of 7');
  await next(p);await title(p,'A clearer picture');
  check('Dream step types in the real guided form',(await p.locator('[data-tour="guide-dream-context"]').inputValue()).startsWith('I arrived in Brussels'));
  await next(p);await count(p,'3 of 7');
  check('Give step shows Maya’s three kept Gives, not a paste screen',await p.locator('[data-tour="guide-gives"] > div').count()===3&&!await p.locator('[data-tour="guide-background"]').count()&&await p.getByRole('button',{name:'Keep my 3 Gives',exact:true}).isEnabled());
  check('Walkthrough text has no double full stops',!/\.\./.test(await p.locator('main').innerText()));
  await placement(p,'[data-tour="guide-gives"]','desktop-gives');await clearCard(p,'[data-tour="guide-gives"]','desktop-gives');
  await next(p);await count(p,'4 of 7');await placement(p,'[data-tour="guide-intro-yes"]','desktop-resident-intro');await clearCard(p,'[data-tour="guide-intro-yes"]','desktop-resident-intro');
  await sidebarClear(p,'Desktop resident');
  await next(p);await title(p,'Both people choose');await next(p);await count(p,'5 of 7');
  check('Conversation belongs to the consented introduction',p.url().includes('cg-e1-maya-portfolio'));
  await next(p);await count(p,'6 of 7');await next(p);await p.getByTestId('guide-closing-card').waitFor();
  check('Resident closing invites a colleague to try it',await p.getByTestId('guide-closing-share').textContent()==='Send this to a colleague so they can try it too.');
  await p.getByTestId('button-tour-finish').click();await p.reload();
  check('Finish stays closed and welcome does not repeat',!await p.getByTestId('guide-pointer-layer').count()&&!await p.getByTestId('demo-welcome').count());

  // All questions navigate, bind a real target, and offer two related questions.
  for(const q of data[1].questions){await show(p,q.id);check(`Resident question ${q.id} has a real answer`,await p.getByTestId('guide-pointer-related').locator('button').count()===2);if(q.id==='why'){await placement(p,'[data-tour="guide-intro-reason"]','desktop-show-why');await clearCard(p,'[data-tour="guide-intro-reason"]','desktop-show-why');}await p.getByTestId('guide-pointer-close').click();}
  await show(p,'why');
  await p.getByTestId('guide-pointer-related-yes').click();await title(p,'You both choose');
  check('Related question opens the matching answer',await p.getByTestId('guide-pointer-related-chat').count()===1);
  await p.getByTestId('guide-pointer-close').click();
  await p.getByTestId('button-role-toggle').click();await p.getByTestId('button-restart-tour').click();
  await p.getByTestId('button-welcome-organizer').click();await count(p,'1 of 8');
  await p.keyboard.press('ArrowRight');await count(p,'2 of 8');await p.keyboard.press('ArrowLeft');await count(p,'1 of 8');
  check('Arrow keys navigate both ways',true);
  await p.keyboard.press('Escape');check('Escape closes for good',!await p.getByTestId('guide-pointer-layer').count());
  for(const q of data[0].questions){await show(p,q.id);check(`Team question ${q.id} has a real answer`,await p.getByTestId('guide-pointer-related').locator('button').count()===2);await p.getByTestId('guide-pointer-close').click();}
  await p.getByTestId('button-role-toggle').click();await p.getByTestId('button-restart-tour').click();await p.getByTestId('button-welcome-organizer').click();await count(p,'1 of 8');
  await p.getByTestId('guide-pointer-play').click();await p.mouse.move(5,5);await count(p,'2 of 8');
  await p.keyboard.press('Shift');await p.waitForTimeout(4300);
  check('Any key pauses Play',(await p.getByTestId('guide-pointer-count').textContent()).trim()==='2 of 8');
  await p.getByTestId('guide-pointer-play').click();await p.getByTestId('guide-pointer-bubble').hover();await p.waitForTimeout(4300);
  check('Hover pauses Play',(await p.getByTestId('guide-pointer-count').textContent()).trim()==='2 of 8');
  await p.locator('h1').first().click();
  check('Independent app click tucks to Resume',!await p.getByTestId('guide-pointer-layer').count()&&(await p.getByTestId('button-role-toggle').innerText()).includes('Resume'));
  await p.getByTestId('button-role-toggle').click();await p.getByTestId('button-resume-guide').click();await count(p,'2 of 8');
  check('Resume returns to the same step',true);
  await p.goto(origin+root+'/matches');await p.waitForTimeout(200);
  check('Independent URL never shows another role’s guide',!await p.getByTestId('guide-pointer-layer').count()&&!await p.getByTestId('guide-closing-card').count());
  await desktop.close();

  const mobile=await context(375),phone=await mobile.newPage();
  await phone.goto(origin+root+'/org/events/e1?tab=people');await phone.getByTestId('button-welcome-organizer').click();await count(phone,'1 of 8');
  await sidebarClear(phone,'Mobile community team');
  await next(phone);await count(phone,'2 of 8');await next(phone);await count(phone,'3 of 8');
  await placement(phone,'[data-tour="waiting-suggestion-accept"]','mobile-review');
  await next(phone);await title(phone,'Accepted');await next(phone);await count(phone,'4 of 8');await placement(phone,'[data-tour="guide-supply-demand"]','mobile-community-four');
  await next(phone);await count(phone,'5 of 8');await placement(phone,'[data-tour="guide-offered"]','mobile-community-five');
  await phone.keyboard.press('Escape');await show(phone,'needs');await placement(phone,'[data-tour="guide-supply-demand"]','mobile-insight');
  check('Mobile needs answer names the real career gap',(await phone.getByTestId('guide-pointer-body').textContent()).includes('wanted by 8 residents and offered by 1'));
  await phone.keyboard.press('Escape');await phone.getByTestId('button-role-toggle').click();await phone.getByTestId('button-restart-tour').click();await phone.getByTestId('button-welcome-attendee').click();await count(phone,'1 of 7');
  await placement(phone,'[data-tour="guide-invite"]','mobile-resident-one');
  await next(phone);await count(phone,'2 of 7');await placement(phone,'[data-tour="guide-dream-context"]','mobile-onboarding');
  await next(phone);await title(phone,'A clearer picture');await next(phone);await count(phone,'3 of 7');
  await placement(phone,'[data-tour="guide-gives"] [data-guide-anchor]','mobile-gives');
  check('Mobile Gives review has exactly three saved offers',await phone.locator('[data-tour="guide-gives"] > div').count()===3&&!await phone.locator('#src-text').count());
  await next(phone);await count(phone,'4 of 7');await placement(phone,'[data-tour="guide-intro-yes"]','mobile-resident-four');
  await phone.keyboard.press('Escape');await phone.getByTestId('button-mobile-events').click();await sidebarClear(phone,'Mobile resident communities');
  check('Mobile Linden Alumni remains reachable without the pill',await phone.locator('#mobile-events').getByText('Linden Alumni',{exact:true}).isVisible());
  await phone.getByTestId('button-mobile-events').click();await show(phone,'why');await placement(phone,'[data-tour="guide-intro-reason"]','mobile-show-why');
  check('Reduced motion has no travelling animation',await phone.getByTestId('guide-pointer-layer').getAttribute('data-phase')==='settled'&&await phone.locator('.gp-word').first().evaluate(el=>getComputedStyle(el).animationName==='none'));
  await mobile.close();

  const moving=await context(1440,'no-preference'),motion=await moving.newPage();
  await motion.goto(origin+root+'/org/events/e1?tab=people');await motion.getByTestId('button-welcome-organizer').click();await count(motion,'1 of 8');
  await next(motion);await count(motion,'2 of 8');
  await motion.evaluate(()=>{
    window.__travel=[];window.__exit=false;const start=performance.now();
    function sample(){const layer=document.querySelector('[data-testid="guide-pointer-layer"]'),a=document.querySelector('[data-testid="guide-pointer-arrow"]');if(layer?.dataset.phase==='exiting')window.__exit=true;if(layer?.dataset.phase==='travelling'&&a){const r=a.getBoundingClientRect();window.__travel.push({x:r.x,y:r.y});}if(performance.now()-start<3000)requestAnimationFrame(sample);}requestAnimationFrame(sample);
  });
  await next(motion);await count(motion,'3 of 8');
  const points=await motion.evaluate(()=>window.__travel),a=points[0],z=points.at(-1),distance=a&&z?Math.hypot(z.x-a.x,z.y-a.y):0;
  check('Route changes have an exit and curved arrival',await motion.evaluate(()=>window.__exit)&&points.length>5&&distance>30&&points.some(p=>Math.abs((z.x-a.x)*(a.y-p.y)-(a.x-p.x)*(z.y-a.y))/distance>2));
  await moving.close();

  const keyboard=await context(),k=await keyboard.newPage();
  await k.goto(origin+root);await k.getByTestId('demo-welcome').waitFor();
  for(let i=0;i<12;i++){
    if(await k.evaluate(()=>document.activeElement?.getAttribute('data-testid')==='button-welcome-attendee'))break;
    await k.keyboard.press('Tab');
  }
  await k.keyboard.press('Enter');await count(k,'1 of 7');
  await k.keyboard.press('ArrowRight');await count(k,'2 of 7');
  await k.keyboard.press('ArrowRight');await title(k,'A clearer picture');
  await k.keyboard.press('ArrowRight');await count(k,'3 of 7');
  await k.keyboard.press('ArrowRight');await count(k,'4 of 7');
  await k.keyboard.press('ArrowRight');await title(k,'Both people choose');
  await k.keyboard.press('ArrowRight');await count(k,'5 of 7');
  await k.keyboard.press('ArrowRight');await count(k,'6 of 7');
  await k.keyboard.press('ArrowRight');await k.getByTestId('guide-closing-card').waitFor();
  check('Resident tour works from welcome to closing using only the keyboard',true);
  for(let i=0;i<12;i++)await k.keyboard.press('Tab');
  check('Closing card keeps keyboard focus inside',await k.getByTestId('guide-closing-card').evaluate(el=>el.contains(document.activeElement)));
  await k.keyboard.press('Escape');
  check('Keyboard can dismiss the closing card',!await k.getByTestId('guide-closing-card').count());
  await keyboard.close();

  const standard=await context(),d=await standard.newPage();
  await d.goto(origin+'/demo/org/events/e2?tab=people');await d.getByTestId('button-welcome-explore').click();
  check('Default pack retains its own content',!(await d.locator('body').innerText()).includes('Linden Houses')&&!await d.getByTestId('show-me-panel').count());
  check('All demo routes remain noindex',await d.locator('meta[name="robots"]').getAttribute('content')==='noindex, nofollow');
  check('Description is the product description',await d.locator('meta[name="description"]').getAttribute('content')==='Dream introduces the people in your community who can help each other.');
  check('Super Admin remains hidden',!(await d.locator('.demo-bar').innerText()).includes('Super Admin'));
  await standard.close();
  check('No production, email or mutation requests',forbidden.length===0);
  check('No browser errors',errors.length===0);
  await writeFile(`${out}/report.json`,JSON.stringify({checks,errors,forbidden,failures},null,2));
  assert.equal(failures.length,0,failures.join('; '));
  console.log(`Completed ${checks.length} checks.`);
}catch(error){
  console.error({error:String(error),errors,forbidden});
  for(const c of browser.contexts())for(const p of c.pages())await p.screenshot({path:`${out}/failure-${browser.contexts().indexOf(c)}.png`}).catch(()=>{});
  throw error;
}finally{await browser.close();}
