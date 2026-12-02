import {test} from 'node:test';
import assert from 'node:assert/strict';
import {OpenAIHTTP,OpenAIProvider} from '../ai/openai.js';
import {emptyLabels} from '../labeling/normalize.js';
import {LABEL_MODEL,SCORING_MODEL,EMBEDDING_MODEL} from '../ai/models.js';

test('unpaid offline contract dry-run validates all request shapes and response accounting',async()=>{
  const previous=process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY='offline-fixture-not-a-key';
  const bodies:any[]=[],settled:unknown[][]=[];
  const http=new OpenAIHTTP({
    reserveSpend:async()=>`reservation-${bodies.length}`,
    recordSpend:async(...args)=>{settled.push(args);return 'actual-row';},
    releaseSpend:async()=>{throw new Error('Unexpected release');},
    fetch:async(url,init)=>{
      assert.match(String(url),/^https:\/\/api\.openai\.com\/v1\//);
      const body=JSON.parse(String(init?.body));bodies.push(body);
      if(body.model===EMBEDDING_MODEL)return Response.json({
        data:body.input.map((_:string,index:number)=>({index,embedding:Array(1536).fill(.01)})),
        usage:{prompt_tokens:11,total_tokens:11},
      });
      assert.equal(body.reasoning_effort,'minimal');
      assert.equal(body.max_completion_tokens,body.response_format.json_schema.name==='dream_why'?512:8192);
      assert.equal(body.response_format.type,'json_schema');
      assert.equal(body.response_format.json_schema.strict,true);
      assert.equal(body.response_format.json_schema.schema.type,'object');
      assert.equal(body.response_format.json_schema.schema.additionalProperties,false);
      assert.ok(!('temperature' in body));assert.ok(!('max_tokens' in body));
      const value=body.response_format.json_schema.name==='dream_label'?{...emptyLabels(),proof_strength:null,who_tags:['role-educator'],self_tags:['role-student'],
        no_signal:{who_tags:null,self_tags:null,provider_tags:null,who_for_tags:null}}
        :body.response_format.json_schema.name==='dream_score'
          ?{scores:[{candidateId:'c0',dims:{direct:80,indirect:20,velocity:60,context:70,actionability:90},total:75,reason:'Specific relevant experience'}]}
          :{text:'Avery wants to learn SQL, and Jordan has experience teaching it.'};
      return Response.json({choices:[{message:{content:JSON.stringify(value)},finish_reason:'stop'}],
        usage:{prompt_tokens:100,completion_tokens:40,prompt_tokens_details:{cached_tokens:20}}});
    },
  });
  try{
    const p=new OpenAIProvider('offline-scope',http);
    assert.equal((await p.labelEntry({side:'dream',slots:{what:{value:'Learn SQL',source:'typed'},
      who:{value:'educator',source:'typed'},self:{value:'student',source:'typed'}},chips:{},taxonomy:[
       {id:'role-educator',kind:'role',canonical:'educator',synonyms:[]},
       {id:'role-student',kind:'role',canonical:'student',synonyms:[]},
      ]})).labeler,LABEL_MODEL);
    assert.equal((await p.embed(['one','two']))[0].length,1536);
    const score=await p.scoreCandidates('Learn SQL',[{candidateId:'original-version-id',text:'Teach SQL',prescore:80,parts:{}}]);
    assert.equal(score[0].candidateId,'original-version-id');
    assert.match(await p.writeIntro({dream:'Learn SQL',give:'Teach SQL',dreamer:'Avery',giver:'Jordan'}),/experience/);
    assert.match(bodies[3].messages[0].content,/one complete plain sentence of at most 22 words/);
    assert.deepEqual(bodies.map(b=>b.model),[LABEL_MODEL,EMBEDDING_MODEL,SCORING_MODEL,SCORING_MODEL]);
    const scoreSchema=bodies[2].response_format.json_schema.schema;
    assert.equal(scoreSchema.additionalProperties,false);
    assert.deepEqual(scoreSchema.required,['scores']);
    assert.equal(scoreSchema.properties.scores.type,'array');
    assert.equal(scoreSchema.properties.scores.items.additionalProperties,false);
    assert.ok(scoreSchema.properties.scores.items.required.includes('candidateId'));
    assert.ok(scoreSchema.properties.scores.items.required.includes('dims'));
    assert.equal(settled.length,4);
    assert.deepEqual(settled[0].slice(1),[100,40,20]);
    assert.deepEqual(settled[1].slice(1),[11,0,0]);
  }finally{
    if(previous===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=previous;
  }
});

test('bounded label recovery changes only the output ceiling and still reserves its full maximum',async()=>{
 const previous=process.env.OPENAI_API_KEY;
 process.env.OPENAI_API_KEY='offline-not-a-key';
 const bodies:any[]=[],reservations:number[]=[];
 const http=new OpenAIHTTP({
  reserveSpend:async(_scope,_kind,_model,cents)=>{reservations.push(cents);return 'offline-reservation';},
  recordSpend:async()=> 'offline-actual',releaseSpend:async()=>{},
  fetch:async(_url,init)=>{
   const body=JSON.parse(String(init?.body));bodies.push(body);
   return Response.json({choices:[{message:{content:JSON.stringify({...emptyLabels(),proof_strength:null,
    who_tags:['educator'],self_tags:['student'],no_signal:{who_tags:null,self_tags:null,provider_tags:null,who_for_tags:null}})}}],
    usage:{prompt_tokens:100,completion_tokens:40}});
  },
 });
 const input={side:'dream' as const,slots:{what:{value:'Learn SQL',source:'typed' as const}},
  chips:{},taxonomy:[{id:'educator',kind:'role' as const,canonical:'educator',synonyms:[]},
   {id:'student',kind:'role' as const,canonical:'student',synonyms:[]}]};
 try{
  await new OpenAIProvider('offline',http).labelEntry(input);
  await new OpenAIProvider('offline',http,{labelMaxOutput:4096}).labelEntry(input);
  assert.equal(bodies[0].max_completion_tokens,8192);assert.equal(bodies[1].max_completion_tokens,4096);
  const {max_completion_tokens:a,...original}=bodies[0],{max_completion_tokens:b,...recovery}=bodies[1];
  assert.deepEqual(original,recovery);
  assert.ok(reservations[0]>reservations[1]&&reservations[1]>0);
  assert.ok(Math.abs(reservations[0]-reservations[1]-.8192)<.001);
 }finally{if(previous===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=previous;}
});
