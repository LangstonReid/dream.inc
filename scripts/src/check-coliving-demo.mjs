// Run against the managed preview. No credentials and no live-service requests.
// node scripts/src/check-coliving-demo.mjs
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const require=createRequire(new URL('../../src/server/package.json',import.meta.url));
const {chromium}=require('playwright');
const origin=process.env.DEMO_TEST_ORIGIN??'http://127.0.0.1:80';
const out='generated-artifacts/coliving-demo';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH??'/repl/tools/bin/chromium',args:['--no-sandbox']});
const checks=[],errors=[],forbidden=[];
const check=(name,test)=>{assert.ok(test,name);checks.push(name);console.log(`PASS ${name}`);};
async function context(width=1440,storageBlocked=false){
  const c=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
  c.setDefaultTimeout(10000);
  if(storageBlocked)await c.addInitScript(()=>{for(const type of ['localStorage','sessionStorage'])Object.defineProperty(window,type,{get(){throw new DOMException('Blocked','SecurityError');}});});
  await c.route('**/*',async r=>{
    const q=r.request(),u=new URL(q.url());
    if(!['GET','HEAD'].includes(q.method())||u.hostname.includes('supabase.')||u.hostname.includes('resend.')||u.pathname.startsWith('/api/')){
      forbidden.push(`${q.method()} ${u.pathname}`);return r.abort();
    }
    return r.continue();
  });
  c.on('page',p=>{
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  });
  return c;
}
async function go(p,path){
  await p.goto(`${origin}${path}`);
  await p.waitForSelector('[data-testid="demo-role-ribbon"]');
}
async function state(p){return p.evaluate(()=>JSON.parse(localStorage.getItem('dream-showcase-state-coliving-v2')));}
async function dismiss(p){if(await p.getByTestId('button-welcome-explore').isVisible())await p.getByTestId('button-welcome-explore').click();}
async function screen(p,name){
  // Wait for the route effect and spotlight layout, not just the persistent card.
  await p.waitForTimeout(250);
  await p.screenshot({path:`${out}/${name}.png`});
  check(`${name}: no horizontal overflow`,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  check(`${name}: plain product wording`,!/[—]|\b(?:AI|algorithm|model|generated)\b/i.test(await p.locator('body').innerText()));
}
try{
  const c=await context(),p=await c.newPage();
  await go(p,'/demo/coliving/org/events/e1?tab=people');
  check('First visit offers a welcome dialog',await p.getByTestId('demo-welcome').isVisible());
  check('Welcome places keyboard focus on a choice',await p.evaluate(()=>document.activeElement?.tagName==='BUTTON'));
  await screen(p,'desktop-welcome');
  await p.getByTestId('button-welcome-attendee').click();
  const residentTitles=[];
  for(let i=0;i<7;i++){
    await p.getByTestId('demo-tour-card').waitFor();
    residentTitles.push(await p.locator('#demo-step-title').innerText());
    if(i===1)await p.getByTestId('input-draft-dreams-0').fill('Find two neighbors for a morning run around the reservoir.');
    if(i===2){await p.getByTestId('button-tour-back').click();check('Tour Back restores the edited draft',(await p.getByTestId('input-draft-dreams-0').inputValue()).includes('reservoir'));await p.getByTestId('button-tour-next').click();}
    await screen(p,`desktop-resident-${i+1}`);
    await p.getByTestId(i===6?'button-tour-finish':'button-tour-next').click();
  }
  check('Resident tour has seven distinct stages',new Set(residentTitles).size===7);
  check('Draft edits reach the local resident profile',(await state(p)).attendee.accounts['demo-attendee'].memberships[0].profile.dreams[0].text.includes('reservoir'));
  await p.goto(`${origin}/demo/coliving/matches`);
  await p.getByRole('button',{name:'Yes, introduce us',exact:true}).click();
  await p.getByRole('link',{name:'Open conversation',exact:true}).waitFor();
  check('Consent unlocks immediately without a reload',(await state(p)).demoConsents['cg-e1-maya-language:A']===true);
  await p.getByRole('link',{name:'Open conversation',exact:true}).click();
  const box=p.locator('#demo-message');
  await box.fill('Would Saturday lunch work for our Spanish exchange?');
  await box.press('Enter');
  await p.getByText('Would Saturday lunch work for our Spanish exchange?',{exact:true}).waitFor();
  check('Conversation sends locally and clears the composer',await box.inputValue()==='');
  const toggle=p.getByRole('switch');
  await toggle.click();
  check('Alert preference updates the local account',(await state(p)).attendee.accounts['demo-attendee'].notify.newMessage===false);
  await screen(p,'desktop-conversation');
  await p.getByTestId('ribbon-role-organizer').click();
  await p.getByTestId('button-role-toggle').click();
  await p.getByTestId('button-restart-tour').click();
  const teamTitles=[];
  for(let i=0;i<7;i++){
    await p.getByTestId('demo-tour-card').waitFor();
    teamTitles.push(await p.locator('#demo-step-title').innerText());
    if(i===0){
      await p.getByTestId('button-save-event').click();
      await p.getByTestId('input-join-link').waitFor();
      check('New fictional community link stays inside its pack',(await p.getByTestId('input-join-link').inputValue()).includes('/demo/coliving/i/'));
    }
    await screen(p,`desktop-team-${i+1}`);
    await p.getByTestId(i===6?'button-tour-finish':'button-tour-next').click();
  }
  check('Community team tour has seven distinct stages',new Set(teamTitles).size===7);
  await p.goto(`${origin}/demo/coliving/org/events/e2?tab=people`);
  await p.getByTestId('select-demo-community').waitFor();
  await p.getByTestId('ribbon-role-attendee').click();
  check('Role switch retains city community',await p.getByTestId('select-demo-community').inputValue()==='e2');
  await p.reload();
  check('Reload retains pack and active community',p.url().includes('/demo/coliving/')&&await p.getByTestId('select-demo-community').inputValue()==='e2');
  const invariants=await p.evaluate(async()=>{
    const {colivingEvents, colivingPeople, colivingMatches,colivingThreads,colivingStories}=await import('/src/data/coliving.ts');
    const {colivingMetrics}=await import('/src/lib/coliving-metrics.ts');
    const {demoIntroductionState,eventPeople,getMatches}=await import('/src/lib/selectors.ts');
    const s=JSON.parse(localStorage.getItem('dream-showcase-state-coliving-v2'));
    const rows=colivingEvents.map(e=>{
      const ms=getMatches(s).filter(m=>m.eventId===e.id),accepted=ms.filter(m=>m.status==='accepted'),unlocked=accepted.filter(m=>demoIntroductionState(s,m).unlocked),metrics=colivingMetrics(s,e.id);
      return {event:e.name,members:eventPeople(e.id,s).length,metricsJoined:metrics.joined,metricsShared:metrics.shared,approved:accepted.length,unlocked:unlocked.length,summary:metrics.summary,metricsMatchesMade:metrics.matchesMade,metricsIntrosAccepted:metrics.acceptedMatches};
    });
    const gives=colivingPeople.flatMap(p=>p.giveEntries),all=colivingMetrics(s);
    return {rows,roster:colivingPeople.length,uniqueGives:new Set(gives).size,gives:gives.length,threeEach:colivingPeople.every(p=>p.dreamEntries.length===3&&p.giveEntries.length===3),reserved:colivingPeople.every(p=>p.email.endsWith('.invalid')),orgJoined:all.joined,coherentPairs:colivingMatches.every(m=>m.aId!==m.bId&&colivingPeople.some(p=>p.id===m.aId&&p.eventIds.includes(m.eventId))&&colivingPeople.some(p=>p.id===m.bId&&p.eventIds.includes(m.eventId))),coherentThreads:colivingThreads.every(t=>colivingMatches.some(m=>m.id===t.matchId&&colivingStories[m.id].consentA&&colivingStories[m.id].consentB)),helped:all.gotHelp,talking:all.talking};
  });
  check('House, city, alumni membership floors reconcile',JSON.stringify(invariants.rows.map(r=>r.members))==='[18,50,24]'&&invariants.rows.every(r=>r.members===r.metricsJoined&&r.members===r.metricsShared));
  check('Approved introductions and mutual consent reconcile',invariants.rows.every(r=>r.approved===r.metricsMatchesMade&&r.unlocked===r.metricsIntrosAccepted));
  check('Organization deduplicates shared residents',invariants.orgJoined===invariants.roster&&invariants.roster===73);
  check('Every person has three Dreams and unique Gives',invariants.threeEach&&invariants.gives===219&&invariants.uniqueGives===219);
  check('Fictional email addresses are reserved and non-deliverable',invariants.reserved);
  check('All pair participants belong to the community',invariants.coherentPairs);
  check('Conversations require mutual consent',invariants.coherentThreads);
  check('Reported help and two-way conversations are present',invariants.helped>0&&invariants.talking>0);
  await writeFile(`${out}/fixture-audit.json`,JSON.stringify(invariants,null,2));
  await p.goto(`${origin}/demo/coliving/admin/matching`);await p.waitForURL(/\/demo\/coliving\/org/);
  check('Admin routes redirect within the demo',!await p.getByRole('button',{name:/Super admin/i}).count());
  check('Demo page has noindex',await p.locator('meta[name="robots"]').getAttribute('content')==='noindex, nofollow');
  await p.goto(`${origin}/demo/org/events/e2?tab=people`);await dismiss(p);
  check('Default demo retains the original cohort',(await p.locator('h1').innerText()).includes('Foundry Cohort'));
  const originalStorage=await p.evaluate(()=>localStorage.getItem('dream-showcase-state-v1'));
  await p.goto(`${origin}/demo/coliving/org/events/e1?tab=people`);
  await p.evaluate(()=>{localStorage.setItem('dream-showcase-draft-v1:e1','default draft sentinel');localStorage.setItem('dream-showcase-draft-coliving-v1:e1','coliving draft sentinel');});
  await p.getByTestId('button-role-toggle').click();
  await p.getByRole('button',{name:'Reset fictional data',exact:true}).click();
  check('Coliving reset leaves default demo storage untouched',await p.evaluate(()=>localStorage.getItem('dream-showcase-state-v1'))===originalStorage);
  check('Reset clears only the selected pack onboarding drafts',await p.evaluate(()=>!localStorage.getItem('dream-showcase-draft-coliving-v1:e1')&&localStorage.getItem('dream-showcase-draft-v1:e1')==='default draft sentinel'));
  await c.close();
  const mobile=await context(375),phone=await mobile.newPage();
  await go(phone,'/demo/coliving');await screen(phone,'mobile-welcome');
  await phone.getByTestId('button-welcome-attendee').focus();await phone.keyboard.press('Enter');
  for(let i=0;i<7;i++){await phone.getByTestId('demo-tour-card').waitFor();await screen(phone,`mobile-resident-${i+1}`);await phone.getByTestId(i===6?'button-tour-finish':'button-tour-next').click();}
  await phone.getByTestId('ribbon-role-organizer').click();await phone.getByTestId('button-role-toggle').click();await phone.getByTestId('button-restart-tour').click();
  for(let i=0;i<7;i++){await phone.getByTestId('demo-tour-card').waitFor();await screen(phone,`mobile-team-${i+1}`);await phone.getByTestId(i===6?'button-tour-finish':'button-tour-next').click();}
  await phone.goto(`${origin}/demo/coliving/matches`);await screen(phone,'mobile-matches');
  await phone.goto(`${origin}/demo/coliving/messages/cg-thread-cg-e1-p000`);await phone.locator('#demo-message').waitFor();await screen(phone,'mobile-conversation');
  const mobileCopy=await phone.locator('body').innerText();check('Visible walkthrough copy avoids prohibited wording',!/[—]|\b(?:AI|algorithm|model|generated)\b/i.test(mobileCopy));
  await mobile.close();
  const blocked=await context(375,true),bp=await blocked.newPage();
  await go(bp,'/demo/coliving');await dismiss(bp);await bp.getByTestId('ribbon-role-attendee').click();await bp.waitForURL(/\/profile$/);await bp.getByRole('heading',{name:'Maya Chen',exact:true}).waitFor();
  check('Storage restrictions do not block exploration',await bp.locator('h1').innerText()==='Maya Chen');await blocked.close();
  check('No live API, auth, email or mutation requests were attempted',forbidden.length===0);
  check('No browser console errors',errors.length===0);
}finally{
  await writeFile(`${out}/checks.json`,JSON.stringify({checks,errors,forbidden},null,2));
  await browser.close();
}
console.log(`${checks.length} checks passed.`);
