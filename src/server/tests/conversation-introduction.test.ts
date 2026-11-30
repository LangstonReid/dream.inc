import {test} from 'node:test';
import assert from 'node:assert/strict';
import {conversationIntroduction} from '../data/live-conversations.js';

const thread={id:'thread',unlocked:true,reason:'A relevant introduction',dream:'old dream',give:'old give'};
const card={unlocked:true,direction:'help-you' as const,explanation:'Matched entry explanation',email:null,mine:'Original dream snapshot',theirs:'Original give snapshot'};
test('conversation metadata uses authorised matched snapshots in both directions',()=>{
  const dreamer=conversationIntroduction(thread,card);
  assert.equal(dreamer.dream,card.mine);assert.equal(dreamer.give,card.theirs);
  assert.equal(dreamer.direction,'help-you');
  const giver=conversationIntroduction(thread,{...card,direction:'help-other',mine:card.theirs,theirs:card.mine});
  assert.equal(giver.dream,card.mine);assert.equal(giver.give,card.theirs);
  assert.equal(giver.direction,'help-other');
});
test('missing consent projection or locked conversation never exposes entries or guesses roles',()=>{
  for(const result of [
    conversationIntroduction(thread),
    conversationIntroduction({...thread,unlocked:false},card),
    conversationIntroduction(thread,{...card,unlocked:false}),
  ]){
    assert.equal(result.dream,undefined);assert.equal(result.give,undefined);
    assert.equal(result.direction,undefined);assert.equal(result.email,null);
  }
});
