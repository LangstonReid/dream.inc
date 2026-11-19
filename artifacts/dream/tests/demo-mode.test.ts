import assert from 'node:assert/strict';
Object.defineProperty(globalThis,'window',{value:{location:{pathname:'/demo/profile',href:'https://app.invalid/demo/profile'}},configurable:true});
const {demoMode,isDemoPath,DEMO_START_PATH}=await import('../src/lib/runtime-mode');
const {liveEnabled,supabase}=await import('../src/lib/live/client');
const {demoAttendee}=await import('../src/lib/demo-seed');
const {computeAccountMatches}=await import('../src/lib/attendee/portfolio');
assert.equal(demoMode,true);
assert.equal(DEMO_START_PATH,'/org/events/e2?tab=people','Tour starts in the organizer People view');
assert.equal(liveEnabled,false,'Demo must not enable hosted account capture');
assert.equal(supabase,null,'Demo must not create a real auth client');
for(const path of ['/demo','/demo/admin','/demo/profile'])assert.equal(isDemoPath(path),true);
for(const path of ['/','/admin','/demolition','/demo-admin'])assert.equal(isDemoPath(path),false);
assert.equal(isDemoPath('/dream/demo/profile','/dream/'),true);
assert.equal(isDemoPath('/demo/profile','/dream/'),false);
const account=demoAttendee();
assert.ok(account.email.endsWith('.invalid'));
assert.equal(account.memberships.length,3);
assert.ok(account.threadIds.length>0);
for(const membership of account.memberships){
  assert.equal(membership.profile.dreams.length,3);
  assert.equal(membership.profile.gives.length,3);
  assert.ok(membership.profile.northStar);
}
assert.ok(computeAccountMatches(account).length>0,'Attendee demonstration needs visible matches');
console.log('Demo boundary, disabled live client, three seeded communities, profiles, conversations and matches passed');
