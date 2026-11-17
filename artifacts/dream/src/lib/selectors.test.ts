import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getMe,getPerson,getMatches,getThreads,getEvents} from './selectors';
import type {StoreState} from './store';
import type {LocalAccount} from './attendee/types';
import type {Person} from '@/data/types';

function state():StoreState{
  return {
    capture:{userId:'real-member',ownedEventIds:[],people:[]},
    attendee:{sessionId:'real-member',accounts:{}},
    createdEvents:[],eventPatches:{},organizationBrandDefaults:{},
    eventBrandingEnabled:{},eventBrandOverrides:{},
  } as unknown as StoreState;
}
test('live selectors never substitute fictional demo identity or communities',()=>{
  const s=state(),me=getMe(s);
  assert.equal(me.id,'real-member');
  assert.equal(me.name,'');
  assert.deepEqual(me.eventIds,[]);
  assert.equal(getPerson(s,'p1'),undefined);
  assert.deepEqual(getEvents(s),[]);
  assert.deepEqual(getMatches(s),[]);
  assert.deepEqual(getThreads(s),[]);
});
test('live self uses the active approved profile and all joined communities',()=>{
  const s=state();
  s.attendee.accounts['real-member']={
    firstName:'Fictional',lastName:'Attendee',activeEventId:'community-b',
    memberships:[
      {eventId:'community-a',completedAt:'2026-11-15',profile:{northStar:'First profile',dreams:[{text:'First goal'}],gives:[{text:'First offer'}]}},
      {eventId:'community-b',completedAt:'2026-11-15',profile:{northStar:'Active profile',dreams:[{text:'Approved goal'}],gives:[{text:'Approved offer'}]}},
    ],
  } as LocalAccount;
  const me=getPerson(s,'real-member')!;
  assert.equal(me.name,'Fictional Attendee');
  assert.equal(me.dream,'Approved goal');
  assert.equal(me.give,'Approved offer');
  assert.equal(me.bio,'Active profile');
  assert.deepEqual(me.eventIds,['community-a','community-b']);
});
test('a person visible in multiple authorized communities retains each event',()=>{
  const s=state();
  s.capture!.people=[
    {id:'other',name:'Fictional Peer',eventIds:['community-a']},
    {id:'other',name:'Fictional Peer',eventIds:['community-b']},
  ] as Person[];
  assert.deepEqual(getPerson(s,'other')!.eventIds,['community-a','community-b']);
  assert.equal(s.capture!.people[0].eventIds.length,1,'Selectors must not mutate the snapshot');
});
