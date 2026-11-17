import assert from 'node:assert/strict';
import {test} from 'node:test';
import {introMailto,summaryLine,type LocalMatch} from './matching';

test('live introduction subject and recipient are encoded and unavailable before unlock',()=>{
  assert.equal(introMailto({unlocked:false,email:'person@example.invalid',host:'Host'}),null);
  assert.equal(introMailto({unlocked:true,email:null,host:'Host'}),null);
  const url=introMailto({unlocked:true,email:'person+tag@example.invalid',host:'Host & Friends'})!;
  assert.equal(decodeURIComponent(url.split('?')[0]),'mailto:person+tag@example.invalid');
  assert.equal(new URLSearchParams(url.split('?')[1]).get('subject'),'Host & Friends introduced us on Dream');
});

test('live card summary uses only the authorized own text and reason',()=>{
  const match={mine:'My exact matched dream',explanation:'The host suggested this reason',intro:{unlocked:false}} as LocalMatch;
  assert.equal(summaryLine(match),'My exact matched dream · The host suggested this reason');
});
