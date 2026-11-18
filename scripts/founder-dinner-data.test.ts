import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {founderDinnerFixture,founderDinnerPeople,founderDinnerCategories,founderDinnerCoverage} from './founder-dinner-data.js';
import {qaPeople} from './qa-data.js';

test('second founder dinner fixture is unseeded, isolated and follows the original 24 x 6 slot convention',()=>{
  assert.equal(founderDinnerFixture.status,'unseeded');
  assert.equal(founderDinnerPeople.length,24);
  assert.equal(new Set(founderDinnerPeople.map(p=>p.email)).size,24);
  assert.equal(qaPeople.length,24);
  assert.ok(founderDinnerPeople.every(p=>!qaPeople.some(q=>q.email===p.email)));
  for(const p of founderDinnerPeople){
    for(const side of ['dream','give'] as const){
      const entries=p.entries.filter(e=>e.side===side);
      assert.deepEqual(entries.map(e=>e.position),[1,2,3]);
      for(const e of entries){
        assert.ok(e.text.length>120);assert.ok(e.who);assert.match(e.text,/remote follow-up/);
        assert.ok(founderDinnerCategories.includes(e.category));
        assert.equal(!!e.self,side==='dream');assert.equal(!!e.proof,side==='give');
      }
    }
  }
  for(const category of founderDinnerCategories)for(const side of ['dream','give']){
    assert.equal(founderDinnerPeople.flatMap(p=>p.entries).filter(e=>e.side===side&&e.category===category).length,12);
  }
});

test('72 declared coverage-intent witnesses are genuine other-person Gives, not scored or labeled output',async()=>{
  assert.equal(founderDinnerCoverage.length,72);
  for(const row of founderDinnerCoverage){
    assert.notEqual(row.dreamPerson,row.givePerson);
    const d=founderDinnerPeople.find(p=>p.email===row.dreamPerson)!;
    const g=founderDinnerPeople.find(p=>p.email===row.givePerson)!;
    assert.equal(d.circle,g.circle);
    assert.ok(d.entries.some(e=>e.side==='dream'&&e.position===row.dreamPosition&&e.category===row.category));
    assert.ok(g.entries.some(e=>e.side==='give'&&e.position===row.givePosition&&e.category===row.category));
  }
  const source=await readFile(new URL('./founder-dinner-data.ts',import.meta.url),'utf8');
  assert.ok(!/^import /m.test(source),'data-only module has no seeding/database/provider imports');
  assert.ok(!/\b(?:fetch|saveEntry|hostedQuery|providerForScope)\(/.test(source));
});
