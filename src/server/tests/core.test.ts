import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fingerprint,emptyLabels,proofStrength,chipLabels,validateTaxonomy,counterpart} from '../labeling/normalize.js';
import {hashedEmbedding,StubProvider} from '../ai/stub.js';
import {providerMode,matchingMinMembers} from '../config.js';
test('matching floor defaults to 20 and accepts a validated smoke-test override',()=>{
  assert.equal(matchingMinMembers({}),20);
  assert.equal(matchingMinMembers({MATCHING_MIN_MEMBERS:'2'}),2);
  for(const value of ['0','-1','2.5','no',''])assert.throws(()=>matchingMinMembers({MATCHING_MIN_MEMBERS:value}),/positive integer/);
});
test('stub is deterministic, normalized, and related terms share dimensions',()=>{
  const a=hashedEmbedding('design product design'),b=hashedEmbedding('design product design'),c=hashedEmbedding('design product');
  assert.deepEqual(a,b);assert.equal(a.length,1536);
  assert.ok(Math.abs(Math.hypot(...a)-1)<1e-10);
  assert.ok(a.reduce((s,v,i)=>s+v*c[i],0)>.9);
  assert.equal(providerMode({}),'stub');
  assert.throws(()=>providerMode({AI_PROVIDER:'openai'}),/OPENAI_API_KEY.*startup/);
});
test('fingerprint ignores cosmetics and includes matching fields',()=>{
  const a=emptyLabels();a.domain_tags=[' Software ','DESIGN'];
  const b={...a,domain_tags:['design','software'],proof_strength:3,specificity:.9,labeler:'different'};
  assert.equal(fingerprint(a),fingerprint(b));
  assert.notEqual(fingerprint(a),fingerprint({...b,capacity_n:1}));
  assert.notEqual(fingerprint(a),fingerprint({...b,urgency:'this_month'}));
});
test('proof, chip resolution, unknown terms and counterpart text',()=>{
  assert.equal(proofStrength(''),0);assert.equal(proofStrength('experience'),1);
  assert.equal(proofStrength('Built production payment services'),2);assert.equal(proofStrength('Helped 10 founders'),3);
  assert.throws(()=>chipLabels('x',{who:{value:'unknown',source:'chip'}},[]),/Unmapped chip/);
  assert.equal(counterpart('give',{what:{value:'Design',source:'typed'},proof:{value:'10 projects',source:'typed'},who:{value:'founders',source:'typed'}}),'Design 10 projects founders');
  const row=emptyLabels();row.domain_tags=['unrecognized'];
  assert.deepEqual(validateTaxonomy(row,[]).unknown,['unrecognized']);
});
test('stub scores and intros have no network dependency',async()=>{
  const p=new StubProvider();
  const scores=await p.scoreCandidates('a',[{candidateId:'b',prescore:62,text:'b',parts:{}}]);
  assert.equal(scores[0].total,62);assert.equal(scores[0].reason,'stub');
  assert.match(await p.writeIntro({dream:'learn',give:'teach',dreamer:'Avery',giver:'Jordan'}),/Avery.*Jordan/);
});
