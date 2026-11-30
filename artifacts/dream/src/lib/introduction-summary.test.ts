import {test} from 'node:test';
import assert from 'node:assert/strict';
import {introductionSummary} from './introduction-summary';

const base={name:'Jonah Feld',unlocked:true,dream:'Find dental practice customers.',give:'Help dental practices choose scheduling software.'};
test('one sentence identifies giver, dreamer and the actual matched entries',()=>{
  const summary=introductionSummary({...base,direction:'help-you'});
  assert.equal(summary,'Jonah Feld (giver) and you (dreamer) were matched because the Give “Help dental practices choose scheduling software” supports the Dream “Find dental practice customers”.');
  assert.match(introductionSummary({...base,direction:'help-other'}),/^You \(giver\) and Jonah Feld \(dreamer\)/);
});
test('missing, locked and long introductions do not invent roles or content',()=>{
  assert.equal(introductionSummary({...base,unlocked:false}),'This introduction is no longer available.');
  assert.doesNotMatch(introductionSummary(base),/\(giver\)|dental/);
  assert.match(introductionSummary({...base,direction:'help-you',give:undefined}),/not both available/);
  const text=introductionSummary({...base,direction:'help-you',give:'Teach SQL. Share examples.'});
  assert.match(text,/“Teach SQL”/);
  assert.doesNotMatch(text,/Share examples/);
});
