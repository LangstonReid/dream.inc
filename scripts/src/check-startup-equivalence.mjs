import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {tokens,topicsOf} from '../../artifacts/dream/src/lib/attendee/text.ts';

const coliving=process.argv.includes('--coliving');
if(coliving)globalThis.window={location:{pathname:'/demo/coliving/'}};
const {people}=await import('../../artifacts/dream/src/data/people.ts');
const {relevance,matches}=await import('../../artifacts/dream/src/data/matches.ts');
const hash=value=>createHash('sha256').update(value).digest('hex');
const baseline=JSON.parse(await readFile('scripts/fixtures/startup-loading-baseline.json','utf8'));
const app=await readFile('artifacts/dream/src/App.tsx','utf8');
assert.equal(hash(app),baseline.appHash);
assert.equal(hash(app.match(/<Routes>[\s\S]*?<\/Routes>/)[0]),baseline.routeTreeSha256,'Route definitions changed');
const main=await readFile('artifacts/dream/src/main.tsx','utf8');
assert.equal(hash(main.replace("import App from './Startup';","import App from './App';")),baseline.originalMainHash,
  'Eager auth capture, cache clearing or root providers changed');
for(const [path,digest]of Object.entries(baseline.sourceHashes))assert.equal(hash(await readFile(path)),digest,path);
const wordmark=await readFile('artifacts/dream/src/components/wordmark.tsx','utf8');
assert.equal(hash(wordmark.match(/export function Wordmark[\s\S]*?\n}/)[0]),baseline.wordmarkHash,'Logo markup changed');
const fixture=await readFile('artifacts/dream/src/data/matches.ts','utf8');
assert.equal(hash(fixture.slice(fixture.indexOf('export function buildReason'))),baseline.fixtureGenerationSha256,
  'Seed IDs, ordering, reasons or generation changed');

// Reference is the unchanged scoring implementation before caching.
function original(a,b){
  const direction=(dream,give)=>{
    const offer=new Set(tokens(give));
    const words=[...new Set(tokens(dream))].filter(word=>offer.has(word)).sort();
    const giveTopics=topicsOf(give);
    const topics=topicsOf(dream).filter(topic=>giveTopics.includes(topic));
    return {score:Math.min(98,words.length*12+topics.length*20),words,topics};
  };
  const ab=direction(a.dream,b.give),ba=direction(b.dream,a.give);
  return ab.score>=ba.score?{...ab,direction:'ab'}:{...ba,direction:'ba'};
}
const started=performance.now();
let comparisons=0;
for(const a of people){
  for(const b of people){
    assert.deepEqual(relevance(a,b),original(a,b),`${a.id}/${b.id}`);
    comparisons++;
  }
}
const edited={dream:'Find accessible housing and interview advice.',give:'I can review subscription pricing.'};
assert.deepEqual(relevance(edited,people[0]),original(edited,people[0]));
edited.dream='Find my first dental practice customers.';
assert.deepEqual(relevance(edited,people[0]),original(edited,people[0]),'Edited text used stale evidence');
if(coliving)assert.strictEqual(matches,(await import('../../artifacts/dream/src/data/coliving.ts')).colivingMatches);
else assert.equal(matches.length,200);
console.log(JSON.stringify({pack:coliving?'coliving':'default',routeTreeIdentical:true,fixtureGenerationIdentical:true,
  equivalentPairs:comparisons,editedTextEquivalent:true,seedMatches:matches.length,
  elapsedMs:Math.round(performance.now()-started)},null,2));
