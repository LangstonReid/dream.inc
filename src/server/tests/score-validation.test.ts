import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ScoreValidationError,validateScoreBatch,SCORING_FORMAT_RETRY_INSTRUCTION} from '../ai/scoring-validation.js';
import {OpenAIProvider,OpenAIHTTP,structuredBody} from '../ai/openai.js';
import {ProviderRetryError} from '../ai/retry.js';
import {runScoreBatch,type BatchDependencies} from '../matching/score-batches.js';
import {displayIntroductionReason,displayReason} from '../matching/reason-display.js';
import type {AIProvider,ScoredCandidate} from '../ai/types.js';
import type {BatchLease} from '../data/score-batches.js';

const words=(n:number)=>Array.from({length:n},(_,i)=>`word${i+1}`).join(' ');
const score=(id:string,n=13):ScoredCandidate=>({candidateId:id,total:75,
  dims:{direct:80,indirect:20,velocity:70,context:75,actionability:90},reason:words(n)});
const candidates=[{candidateId:'one',text:'Public offer one',prescore:70,parts:{}},
  {candidateId:'two',text:'Public offer two',prescore:60,parts:{}}];

test('accept full 13–20-word reasons; reject empty, >20 and invalid whole batches',()=>{
  for(const n of [1,12,13,20]){
    const reason=` \t${words(n).replaceAll(' ','\\n').replaceAll('\\n','\n')}  `;
    const rows=validateScoreBatch([{...score('one',n),reason}],['one']);
    assert.equal(rows[0].reason,reason,'storage value is not shortened or normalized');
    assert.ok(displayReason(rows[0].reason).split(/\s+/).length<=12);
  }
  for(const reason of ['', ' \n\t ',words(21),'\0','\ud800']){
    assert.throws(()=>validateScoreBatch([{...score('one'),reason}],['one']),ScoreValidationError);
  }
  for(const rows of [[score('one'),score('one')],[score('other'),score('two')],
    [score('one')],[score('one'),score('two',21)]]){
    assert.throws(()=>validateScoreBatch(rows,['one','two']),ScoreValidationError);
  }
  assert.equal(displayReason(null),'');
  assert.equal(displayReason(words(12)),words(12));
  assert.equal(displayReason(words(20)),`${words(12)}…`);
  assert.equal(displayIntroductionReason(words(22)),words(22));
  assert.equal(displayIntroductionReason(words(23)),`${words(22)}…`);
});

test('retry adds only authorized formatting instruction, not base judgment/model/input/schema changes',()=>{
  const input={dream:'A request',candidates:[]},schema={type:'object'};
  const normal=structuredBody('score',input,schema,8192);
  const retry=structuredBody('score',input,schema,8192,true);
  assert.equal(normal.messages.length,2);
  assert.deepEqual(retry.messages,[normal.messages[0],{role:'system',content:SCORING_FORMAT_RETRY_INSTRUCTION},normal.messages[1]]);
  assert.deepEqual({...retry,messages:normal.messages},normal);
  assert.equal(structuredBody('label',input,schema,8192,true).messages.length,2);
});

test('mocked transport settles usage for invalid output; score errors are typed and full retry reason survives',async()=>{
  const previous=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='offline-not-a-real-key';
  let responseContent='{broken JSON',settlements=0;
  const requests:any[]=[];
  const http=new OpenAIHTTP({
    reserveSpend:async()=> 'offline-reservation',releaseSpend:async()=>{throw Error('Unexpected release');},
    recordSpend:async()=>{settlements++;return 'offline-actual';},
    fetch:async(_url,init)=>{
      requests.push(JSON.parse(String(init?.body)));
      return Response.json({choices:[{message:{content:responseContent}}],
        usage:{prompt_tokens:20,completion_tokens:20}});
    },
  });
  try{
    const provider=new OpenAIProvider('offline',http);
    await assert.rejects(provider.scoreCandidates('Request',candidates),ScoreValidationError);
    responseContent=JSON.stringify({scores:[score('c0',13),score('c1',21)]});
    await assert.rejects(provider.scoreCandidates('Request',candidates),ScoreValidationError);
    responseContent=JSON.stringify({scores:[score('c0',20),score('c1',13)]});
    const result=await provider.scoreCandidates('Request',candidates,{formatRetry:true});
    assert.equal(result[0].reason,words(20));
    assert.deepEqual(result.map(s=>s.candidateId),['one','two']);
    assert.equal(requests[2].messages[1].content,SCORING_FORMAT_RETRY_INSTRUCTION);
    assert.equal(settlements,3,'no fabricated usage or free invalid completions');
  }finally{if(previous===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=previous;}
});

function memoryBatches(){
  const rows=new Map<string,{id:string;status:string;failures:number;lease?:string;scores?:ScoredCandidate[]}>();
  let sequence=0,completed=0,released=0;
  const log:unknown[]=[];
  const deps:BatchDependencies={
    claim:async(_scope,dream)=>{
      let row=rows.get(dream);
      if(!row){row={id:dream,status:'ready',failures:0};rows.set(dream,row);}
      if(['running','completed','skipped'].includes(row.status))return undefined;
      row.status='running';row.lease=`lease-${++sequence}`;
      return {id:row.id,lease_token:row.lease,format_retry:row.failures===1};
    },
    fail:async lease=>{
      const row=rows.get(lease.id)!;assert.equal(row.lease,lease.lease_token);
      row.failures++;row.status=row.failures===1?'retry_pending':'skipped';
      return row.status as 'retry_pending'|'skipped';
    },
    complete:async(lease,_ids,scores)=>{
      const row=rows.get(lease.id)!;row.scores=scores;row.status='completed';completed++;
    },
    release:async lease=>{const row=rows.get(lease.id)!;row.status=row.failures?'retry_pending':'ready';released++;},
    log:event=>{log.push(event);},
  };
  return {rows,deps,log,completed:()=>completed,released:()=>released};
}
const fakeProvider=(fn:AIProvider['scoreCandidates'])=>({
  scoreCandidates:fn,embeddingSpace:'offline',labelEntry:async()=>{throw Error('unused');},
  embed:async()=>{throw Error('unused');},writeIntro:async()=>{throw Error('unused');},
});

test('one durable formatting retry only; invalid final row writes nothing and later Dreams advance',async()=>{
  const state=memoryBatches(),flags:boolean[]=[];
  const bad=fakeProvider(async(_dream,_candidates,options)=>{
    flags.push(!!options?.formatRetry);return [score('one'),score('two',21)];
  });
  assert.equal(await runScoreBatch('scope','bad','SECRET ATTENDEE TEXT',candidates,bad,state.deps),'retry_pending');
  assert.equal(state.completed(),0,'earlier valid response row was not partially saved');
  const good=fakeProvider(async()=>[score('one',20),score('two')]);
  assert.equal(await runScoreBatch('scope','later','Later Dream',candidates,good,state.deps),'completed');
  assert.equal(state.rows.get('later')?.scores?.[0].reason,words(20));
  // A new dependency object simulates a worker/runner restart sharing durable state.
  assert.equal(await runScoreBatch('scope','bad','Request',candidates,bad,{...state.deps}),'skipped');
  assert.equal(await runScoreBatch('scope','bad','Request',candidates,bad,state.deps),'unchanged');
  assert.deepEqual(flags,[false,true]);
  assert.equal(state.rows.get('bad')?.failures,2);
  assert.ok(!JSON.stringify(state.log).includes('SECRET'));
});

test('budget/provider/storage errors keep their identity and never consume a formatting failure',async()=>{
  for(const error of [new Error('budget'),new ProviderRetryError(),new Error('storage unavailable')]){
    const state=memoryBatches(),provider=fakeProvider(async()=>{throw error;});
    await assert.rejects(runScoreBatch('scope','dream','Request',candidates,provider,state.deps),e=>e===error);
    assert.equal(state.rows.get('dream')?.failures,0);assert.equal(state.released(),1);
    assert.equal(state.log.length,0);
  }
  const state=memoryBatches();
  await runScoreBatch('scope','dream','Request',candidates,fakeProvider(async()=>{throw new ScoreValidationError();}),state.deps);
  const providerError=new ProviderRetryError();
  await assert.rejects(runScoreBatch('scope','dream','Request',candidates,
    fakeProvider(async()=>{throw providerError;}),state.deps),e=>e===providerError);
  assert.equal(state.rows.get('dream')?.failures,1);
  assert.equal(state.rows.get('dream')?.status,'retry_pending');
});

test('public matching projections shorten reasons, never moderation reports or message bodies',async()=>{
  const live=await readFile(new URL('../data/live.ts',import.meta.url),'utf8');
  const communications=await readFile(new URL('../data/communications.ts',import.meta.url),'utf8');
  const emails=await readFile(new URL('../notification-templates.ts',import.meta.url),'utf8');
  assert.match(live,/displayReason\(s\.reason\)/);
  assert.match(live,/explanation:displayIntroductionReason\(row\.explanation\)/);
  assert.match(communications,/reason:displayIntroductionReason\(thread\.reason\)/);
  assert.match(communications,/operation==='inbox'/);
  assert.match(emails,/displayIntroductionReason\(kind==='introduced'\?context\.reason:privateIntroductionReason/);
});
