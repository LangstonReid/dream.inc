import assert from 'node:assert/strict';
import {test} from 'node:test';
import {organizerCard,type OrganizerStatus,type Pair} from './organizer-matching';

test('organizer adapter retains all five exact persisted labels and the floor flag',()=>{
  const states:OrganizerStatus[]=['Suggested','Intro sent','One said yes','Introduced','Passed'];
  for(const organizer_status of states){
    const pair:Pair={person_a:'person-a',person_b:'person-b',aId:'auth-a',bId:'auth-b',headline_score:60,
      reason:'A shared goal',status:'seen',computed_at:'2026-11-17T00:00:00Z',organizer_status,filled:true};
    const card=organizerCard(pair,'event');
    assert.equal(card.organizerStatus,organizer_status);
    assert.equal(card.status,organizer_status==='Suggested'?'pending':organizer_status==='Passed'?'skipped':'accepted');
    assert.equal(card.filled,true);
    assert.equal(card.aId,'auth-a');
    assert.equal(card.id,'person-a:person-b');
    assert.equal(card.eventId,'event');
    assert.equal(card.reason,pair.reason);
  }
});
