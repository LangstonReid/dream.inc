// Local-only walkthrough regression. Requests to live services and all writes are blocked.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const require=createRequire(new URL('../../src/server/package.json',import.meta.url));
const {chromium}=require('playwright');
const origin=process.env.DEMO_TEST_ORIGIN??'http://127.0.0.1:80';
const out='generated-artifacts/coliving-demo',key='dream-showcase-state-coliving-v3';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH??'/repl/tools/bin/chromium',args:['--no-sandbox']});
const previous=process.env.DEMO_TEST_PHASE==='details'?JSON.parse(await readFile(`${out}/checks.json`,'utf8')):null;
const checks=previous?.checks??[],errors=previous?.errors??[],forbidden=previous?.forbidden??[];
const check=(name,test)=>{assert.ok(test,name);checks.push(name);console.log(`PASS ${name}`);};
async function context(width=1440,storageBlocked=false){
  const c=await browser.newContext({viewport:{width,height:width===1440?789:812},reducedMotion:'reduce'});
  c.setDefaultTimeout(10000);
  if(storageBlocked)await c.addInitScript(()=>{for(const type of ['localStorage','sessionStorage'])Object.defineProperty(window,type,{get(){throw new DOMException('Blocked','SecurityError');}});});
  await c.route('**/*',async r=>{
    const q=r.request(),u=new URL(q.url());
    if(!['GET','HEAD'].includes(q.method())||u.hostname.includes('supabase.')||u.hostname.includes('resend.')||u.pathname.startsWith('/api/')){
      forbidden.push(`${q.method()} ${u.pathname}`);return r.abort();
    }return r.continue();
  });
  c.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});});
  return c;
}
async function go(p,path){
  await p.goto(`${origin}${path}`);
  await p.getByTestId('demo-role-ribbon').waitFor();
}
const state=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
async function dismiss(p){if(await p.getByTestId('button-welcome-explore').isVisible())await p.getByTestId('button-welcome-explore').click();}
async function screen(p,name){
  await p.waitForTimeout(250);
  await p.screenshot({path:`${out}/${name}.png`});
  check(`${name}: no horizontal overflow`,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const text=await p.locator('body').innerText();
  check(`${name}: plain Brussels copy`,!/[—]|\b(?:AI|algorithm|model|generated|Common Ground|Los Angeles|Silver Lake|Echo Park)\b|\.example\.invalid/i.test(text));
  const card=p.getByTestId('demo-tour-card');
  if(await card.isVisible()){
    const box=await card.boundingBox(),button=p.getByTestId('button-tour-next').or(p.getByTestId('button-tour-finish'));
    const footer=await button.boundingBox();
    check(`${name}: tour controls stay in the viewport`,box.y>=0&&box.y+box.height<=p.viewportSize().height+1&&footer.y+footer.height<=p.viewportSize().height);
  }
}
async function residentTour(p,prefix,exercise=false){
  await p.getByTestId('button-welcome-attendee').click();
  const titles=[];
  for(let i=0;i<7;i++){
    await p.getByTestId('demo-tour-card').waitFor();
    titles.push(await p.locator('#demo-step-title').innerText());
    if(i===1){
      await p.getByTestId('chip-coach-situation-new-city').waitFor();
      check(`${prefix}: step two uses the real guided questions`,p.url().includes('/onboard?')&&!await p.getByTestId('input-draft-dreams-0').count());
      if(exercise){
        for(const testId of ['chip-coach-hardest-shared-interests','chip-coach-progress-real-friends','chip-coach-people-local-guide']){
          await p.getByRole('button',{name:/^Continue/}).click();
          await p.getByTestId(testId).waitFor();
        }
        check('Guided questions advance using the page controls',await p.getByTestId('chip-coach-people-local-guide').isVisible());
      }
    }
    if(i===2){
      await p.locator('main textarea').first().waitFor();
      check(`${prefix}: Gives uses the real background screen`,p.url().includes('tour=gives'));
      if(exercise) {
        await p.getByRole('button',{name:'Organise my background',exact:true}).click();
        await p.getByTestId('panel-structure').waitFor();
        check('Gives has a main goal and advances without the goal error',!(await p.locator('main').innerText()).includes('Write your main goal at the top to continue'));
      }
    }
    if(i===3)await p.getByTestId('demo-match-cg-e1-maya-portfolio').waitFor();
    if(i===6){
      check(`${prefix}: closing card includes the contact and share control`,await p.getByTestId('button-copy-demo-link-attendee').isVisible()&&await p.getByTestId('link-pilot-email').isVisible());
      check(`${prefix}: closing explains the free pilot`,(await p.getByTestId('demo-tour-card').innerText()).includes('Setup takes about a week. Your pilot is free.'));
      await p.getByTestId('button-copy-demo-link-attendee').click();
      await p.waitForFunction(()=>document.querySelector('[data-testid="button-copy-demo-link-attendee"]')?.textContent?.includes('Link copied')||document.querySelector('[data-testid="button-copy-demo-link-attendee-fallback"]'));
      check(`${prefix}: sharing copies or exposes a selectable link`,true);
    }
    await screen(p,`${prefix}-resident-${i+1}`);
    await p.getByTestId(i===6?'button-tour-finish':'button-tour-next').click();
  }
  check(`${prefix}: resident tour has seven distinct stages`,new Set(titles).size===7);
}
async function teamTour(p,prefix,exercise=false){
  await p.getByTestId('ribbon-role-organizer').click();
  await p.getByTestId('button-role-toggle').click();
  await p.getByTestId('button-copy-demo-link-guide').waitFor();
  check(`${prefix}: guide offers a forwardable demo link`,await p.getByTestId('button-copy-demo-link-guide').isVisible());
  await p.getByTestId('button-restart-tour').click();
  await p.getByTestId('button-welcome-organizer').click();
  const titles=[];
  for(let i=0;i<8;i++){
    await p.getByTestId('demo-tour-card').waitFor();titles.push(await p.locator('#demo-step-title').innerText());
    if(i===0&&exercise){
      await p.getByTestId('button-save-event').click();
      await p.getByTestId('input-join-link').waitFor();
      check('New community stays inside the selected pack',(await p.getByTestId('input-join-link').inputValue()).includes('/demo/coliving/i/'));
    }
    if(i===3)await p.locator('[data-tour="insight-wanted"][data-tour-active="true"]').waitFor();
    if(i===4)await p.locator('[data-tour="insight-offered"][data-tour-active="true"]').waitFor();
    if(i===5)await p.locator('[data-tour="impact-export"][data-tour-active="true"]').waitFor();
    if(i===7)check(`${prefix}: team closing offers a demo link`,await p.getByTestId('button-copy-demo-link-organizer').isVisible());
    await screen(p,`${prefix}-team-${i+1}`);
    await p.getByTestId(i===7?'button-tour-finish':'button-tour-next').click();
  }
  check(`${prefix}: community tour has eight distinct stages`,new Set(titles).size===8);
}
try{
  const c=await context(),p=await c.newPage();
  await go(p,'/demo/coliving/org/events/e1?tab=people');
  if(process.env.DEMO_TEST_PHASE!=='details'){
  check('Welcome focuses a keyboard accessible choice',await p.evaluate(()=>document.activeElement?.tagName==='BUTTON'));
  check('Welcome gives an honest time estimate',await p.getByTestId('text-welcome-duration').innerText()==='About 3 minutes each.');
  await screen(p,'desktop-welcome');
  await residentTour(p,'desktop',true);
  check('Practice does not replace Maya’s saved profile',(await state(p)).attendee.accounts['demo-attendee'].memberships[0].profile.dreams[0].text.includes('before 8am'));
  await p.goto(`${origin}/demo/coliving/matches`);
  check('Maya has five introductions across house and alumni',await p.locator('[data-testid^="demo-match-"]').count()===5);
  const places=await p.getByTestId('match-resident-location').allTextContents();
  check('Cross-house and alumni origins are visible',places.includes('Cedar House')&&places.includes('Alumni · Paris'));
  await p.getByRole('button',{name:'Yes, introduce us',exact:true}).click();
  await p.getByRole('link',{name:'Open conversation',exact:true}).waitFor();
  check('Consent unlocks locally without a reload',(await state(p)).demoConsents['cg-e1-maya-portfolio:A']===true);
  await p.getByRole('link',{name:'Open conversation',exact:true}).click();
  const box=p.locator('#demo-message');await box.fill('Could we look at my portfolio on Wednesday?');await box.press('Enter');
  await p.getByText('Could we look at my portfolio on Wednesday?',{exact:true}).waitFor();
  check('Conversation sends locally and clears its composer',await box.inputValue()==='');
  await p.getByRole('switch').click();
  check('Email toggle changes only the demo account',(await state(p)).attendee.accounts['demo-attendee'].notify.newMessage===false);
  await screen(p,'desktop-conversation');
  await teamTour(p,'desktop',true);
  }else await dismiss(p);
  await p.goto(`${origin}/demo/coliving/org/events/e1?tab=analytics`);
  check('Comparison starts with percentages',await p.getByTestId('toggle-percent').isChecked());
  check('Joined comparison does not default to minus 32 people',!(await p.getByTestId('card-q5').innerText()).includes('-32 people'));
  check('One offer uses singular grammar',(await p.getByTestId('card-q2').innerText()).includes('compared with 1 offer.')&&!(await p.getByTestId('card-q2').innerText()).includes('1 offers'));
  await p.getByTestId('info-card-q2').click();
  check('Inline help contains an explanation and a tip',await p.getByText('Tip: A gap in career introductions might be a reason to invite an alumnus, not ask residents to write more.',{exact:true}).isVisible());
  await p.keyboard.press('Escape');
  await p.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='info-card-q2');
  check('Inline help restores keyboard focus',await p.getByTestId('info-card-q2').evaluate(el=>el===document.activeElement));
  await p.getByTestId('button-details-q2').click();
  check('The largest topic gap shows real entries',(await p.getByTestId('card-q2').innerText()).includes("I'd like")&&!await p.getByTestId('card-q2').getByText('No one has written one yet.',{exact:true}).count());
  await screen(p,'desktop-insights');
  const invariants=await p.evaluate(async key=>{
    const {colivingEvents,colivingPeople,colivingMatches,colivingThreads,colivingStories,colivingResidents}=await import('/src/data/coliving.ts');
    const {colivingMetrics}=await import('/src/lib/coliving-metrics.ts');
    const {demoIntroductionState,eventPeople,getMatches}=await import('/src/lib/selectors.ts');
    const s=JSON.parse(localStorage.getItem(key));
    const rows=colivingEvents.map(e=>{
      const ms=getMatches(s).filter(m=>m.eventId===e.id),approved=ms.filter(m=>m.status==='accepted'),unlocked=approved.filter(m=>demoIntroductionState(s,m).unlocked),m=colivingMetrics(s,e.id);
      return {event:e.name,members:eventPeople(e.id,s).length,joined:m.joined,shared:m.shared,approved:approved.length,unlocked:unlocked.length,matchesMade:m.matchesMade,introsAccepted:m.acceptedMatches,talking:m.talking,helped:m.gotHelp,categories:m.categories,stories:m.stories,attention:m.attention,connectors:m.connectors};
    });
    const gives=colivingPeople.flatMap(p=>p.giveEntries),dreams=colivingPeople.flatMap(p=>p.dreamEntries),all=colivingMetrics(s);
    return {rows,roster:colivingPeople.length,uniqueGives:new Set(gives).size,uniqueDreams:new Set(dreams).size,threeEach:colivingPeople.every(p=>p.dreamEntries.length===3&&p.giveEntries.length===3),ages:colivingResidents.every(p=>p.age>=22&&p.age<=35),reserved:colivingPeople.every(p=>p.email.endsWith('.invalid')),orgJoined:all.joined,
      coherentPairs:colivingMatches.every(m=>m.aId!==m.bId&&[m.aId,m.bId].every(id=>colivingPeople.some(p=>p.id===id&&p.eventIds.includes(m.eventId)))),
      coherentThreads:colivingThreads.every(t=>colivingStories[t.matchId].consentA&&colivingStories[t.matchId].consentB)};
  },key);
  check('House, city and alumni counts reconcile',JSON.stringify(invariants.rows.map(r=>r.members))==='[18,50,24]'&&invariants.rows.every(r=>r.members===r.joined&&r.members===r.shared));
  check('Approved and mutual introductions reconcile',invariants.rows.every(r=>r.approved===r.matchesMade&&r.unlocked===r.introsAccepted));
  check('Organization counts the 73 people once',invariants.orgJoined===73&&invariants.roster===73);
  check('Every person has three unique Dreams and Gives',invariants.threeEach&&invariants.uniqueDreams===219&&invariants.uniqueGives===219);
  check('Resident ages fit the intended group',invariants.ages);
  check('Fictional addresses cannot receive email',invariants.reserved);
  check('Every pair belongs to its community',invariants.coherentPairs);
  check('Seeded conversations require both yeses',invariants.coherentThreads);
  check('Willow has five residents helped and nine talking',invariants.rows[0].helped===5&&invariants.rows[0].talking===9);
  check('Two approved stories appear in each community',invariants.rows.every(r=>r.stories.length===2&&r.stories.every(s=>s.approved)));
  const visibleStories=p.getByTestId('card-stories').locator('[data-testid^="text-story-"]');
  check('Both approved story texts render on the page',await visibleStories.count()===2&&(await visibleStories.allTextContents()).every(s=>s.length>80)&&await visibleStories.first().isVisible());
  await p.goto(`${origin}/demo/coliving/org/events/e1?tab=people`);
  const suggested=p.getByTestId('stat-suggested');
  const tabCount=Number((await p.getByTestId('tab-event-matches').innerText()).replace(/\D/g,''));
  check('Suggested total equals Matches badge',Number(await suggested.locator('[data-stat]').innerText())===tabCount);
  check('Team acceptance and waiting are explicit',(await suggested.innerText()).includes('9 accepted by the team · 2 awaiting review'));
  check('Finished tour stays closed after reload',!await p.getByTestId('demo-tour-card').count()&&!await p.getByTestId('demo-welcome').count());
  const returned=await c.newPage();await go(returned,'/demo/coliving/matches');
  check('A return visit in a new tab does not repeat welcome',!await returned.getByTestId('demo-welcome').count());await returned.close();
  const restartTeam=async()=>{
    await p.getByTestId('button-role-toggle').click();
    await p.getByTestId('button-restart-tour').click();
    await p.getByTestId('button-welcome-organizer').click();
    await p.getByTestId('demo-tour-card').waitFor();
  };
  await restartTeam();
  await p.getByRole('link',{name:'Analytics',exact:true}).first().click();
  await p.getByTestId('demo-tour-card').waitFor({state:'hidden'});
  check('Sidebar navigation minimises the tour to Guide',await p.getByTestId('button-role-toggle').isVisible());
  await restartTeam();
  for(let i=0;i<7;i++){await p.getByTestId('button-tour-next').click();await p.waitForTimeout(100);}
  await p.getByTestId('button-tour-finish').waitFor();
  await p.getByTestId('ribbon-role-attendee').click();
  await p.getByTestId('demo-tour-card').waitFor({state:'hidden'});
  check('Switching role closes the final card',!await p.getByTestId('demo-tour-card').count());
  await p.goto(`${origin}/demo/coliving/matches`);
  check('A direct URL never resumes an unrelated tour card',!await p.getByTestId('demo-tour-card').count());
  check('Resident detail does not duplicate the house',!(await p.locator('main').innerText()).includes('Willow House · Willow House'));
  await restartTeam();
  await p.getByTestId('button-tour-close').click();await p.reload();await p.getByTestId('demo-role-ribbon').waitFor();
  check('X stays closed after a reload',!await p.getByTestId('demo-tour-card').count()&&!await p.getByTestId('demo-welcome').count());
  check('Every community shows two or three attention cases',invariants.rows.every(r=>r.attention.length>=2&&r.attention.length<=3));
  check('Every community shows four contributors',invariants.rows.every(r=>r.connectors.length===4));
  check('Both ambassadors appear among house and city contributors',invariants.rows.slice(0,2).every(r=>['p001','p006'].every(id=>r.connectors.some(c=>c.id===id))));
  check('Demand and supply reveal different gaps',invariants.rows.slice(0,2).every(r=>{
    const career=r.categories.find(x=>x.label==='Career introductions'),language=r.categories.find(x=>x.label==='Language exchange');
    return career.wanted>career.offered&&career.wanted<r.members&&language.offered>language.wanted&&language.offered<r.members&&new Set(r.categories.map(x=>x.wanted)).size>3;
  }));
  await writeFile(`${out}/fixture-audit.json`,JSON.stringify(invariants,null,2));
  await p.goto(`${origin}/demo/coliving/org/events/e1?tab=people`);
  check('Large stat numerals use Instrument Sans',(await p.locator('[data-stat]').first().evaluate(el=>getComputedStyle(el).fontFamily)).includes('Instrument Sans'));
  await p.getByTestId('info-invited').click();await p.keyboard.press('Escape');
  await p.goto(`${origin}/demo/coliving/admin/matching`);await p.waitForURL(/\/demo\/coliving\/org/);
  check('Super admin stays hidden',!await p.getByRole('button',{name:/Super admin/i}).count());
  check('Demo keeps noindex',await p.locator('meta[name="robots"]').getAttribute('content')==='noindex, nofollow');
  await p.goto(`${origin}/demo/org/events/e2?tab=people`);await dismiss(p);
  check('Default demo keeps the original cohort',(await p.locator('h1').innerText()).includes('Foundry Cohort'));
  check('Default pack also hides Super Admin',!await p.getByRole('link',{name:/super admin/i}).count()&&!await p.getByRole('button',{name:/super admin/i}).count());
  await p.goto(`${origin}/demo/admin`);await p.waitForURL(/\/demo\/org/);
  check('Default admin routes redirect to the community team',!p.url().includes('/admin'));
  const originalStorage=await p.evaluate(()=>localStorage.getItem('dream-showcase-state-v1'));
  await p.goto(`${origin}/demo/coliving/org/events/e1?tab=people`);
  await p.evaluate(()=>{localStorage.setItem('dream-showcase-draft-v1:e1','default sentinel');localStorage.setItem('dream-showcase-draft-coliving-v2:e1','coliving sentinel');});
  await p.getByTestId('button-role-toggle').click();await p.getByRole('button',{name:'Reset fictional data',exact:true}).click();
  check('Pack reset leaves default demo state unchanged',await p.evaluate(()=>localStorage.getItem('dream-showcase-state-v1'))===originalStorage);
  check('Pack reset only clears coliving practice drafts',await p.evaluate(()=>!localStorage.getItem('dream-showcase-draft-coliving-v2:e1')&&localStorage.getItem('dream-showcase-draft-v1:e1')==='default sentinel'));
  await c.close();
  const mobile=await context(375),phone=await mobile.newPage();
  await go(phone,'/demo/coliving');await screen(phone,'mobile-welcome');
  await residentTour(phone,'mobile');
  await teamTour(phone,'mobile');
  await phone.goto(`${origin}/demo/coliving/matches`);await screen(phone,'mobile-matches');
  await phone.goto(`${origin}/demo/coliving/messages/cg-thread-cg-e1-maya-run`);await phone.locator('#demo-message').waitFor();await screen(phone,'mobile-conversation');
  await mobile.close();
  const blocked=await context(375,true),bp=await blocked.newPage();
  await go(bp,'/demo/coliving');await dismiss(bp);await bp.getByTestId('ribbon-role-attendee').click();await bp.waitForURL(/\/profile$/);await bp.getByRole('heading',{name:'Maya Chen',exact:true}).waitFor();
  check('Storage restrictions do not prevent exploration',await bp.locator('h1').innerText()==='Maya Chen');await blocked.close();
  check('No live services or write requests were attempted',forbidden.length===0);
  check('No browser console errors',errors.length===0);
}finally{
  await writeFile(`${out}/checks.json`,JSON.stringify({checks,errors,forbidden},null,2));await browser.close();
}
console.log(`${checks.length} checks passed.`);
