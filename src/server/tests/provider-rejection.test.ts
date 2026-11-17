import {test} from 'node:test';
import assert from 'node:assert/strict';
import {OpenAIHTTP} from '../ai/openai.js';
import {ProviderRetryError} from '../ai/retry.js';
test('explicit quota rejection releases reservation without recording invented usage',async()=>{
 const previous=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='offline-fixture';
 let released=0;
 try{
 const client=new OpenAIHTTP({
  reserveSpend:async()=> 'offline-reservation',
  releaseSpend:async()=>{released++;},
  recordSpend:async()=>{throw new Error('Rejected response has no actual usage');},
  fetch:async()=>Response.json({error:{code:'insufficient_quota',message:'DO NOT LOG THIS'}},{status:429}),
 },{sleep:async()=>{},now:()=>0,log:()=>{}});
 await assert.rejects(client.request('offline','label','chat/completions',{model:'gpt-5-mini-2025-08-07'},8192),
   ProviderRetryError);
  assert.equal(released,5);
 }finally{if(previous===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=previous;}
});
