import {readFile,writeFile} from 'node:fs/promises';
import {db,checked,rpc} from '../src/server/data/client.js';
import {claimIntro,matchForIntro,saveIntro,releaseIntro} from '../src/server/data/matching.js';
import {providerForScope} from '../src/server/ai/index.js';
import {founderId} from './founder-dinner-run.js';
const scope='23340cda-344b-46b5-a6c4-f07a28b33dac',match='7d7701fe-f981-4838-b1f6-56883a6068c8';
async function main(){
 if(!process.argv.includes('--confirm-three-cents'))throw Error('Explicit one-introduction3-cent authorization required');
 const path='generated-artifacts/founder-single-intro.json';
 try{await readFile(path);throw Error('Existing checkpoint: inspect before any repeat');}catch(e:any){if(e.code!=='ENOENT')throw e;}
 const s=checked(await db().from('scopes').select('matching_paused,labels').eq('id',scope).single());
 if(!s?.matching_paused||s.labels?.fixture!=='founder-dinner-v1')throw Error('Paused Founder fixture required');
 const open=checked(await db().from('qa_corrective_authorizations').select('id').eq('scope_id',scope).is('closed_at',null))??[];
 if(open.length)throw Error('Close corrective authorization first');
 const m=await matchForIntro(match);
 if(m.match.scope_id!==scope||m.match.intro_text||m.match.unlocked_at)throw Error('Unexpected match state');
 const id=founderId('single-intro-three-cents');
 let permit=checked(await db().from('qa_single_intro_authorizations').select('*').eq('id',id).maybeSingle());
 if(permit?.started_at)throw Error('Previously started authorization; no automatic repeat');
 if(!permit)permit=checked(await db().from('qa_single_intro_authorizations').insert({id,scope_id:scope,match_id:match,cap_cents:3}).select('*').single());
 if(!permit||permit.match_id!==match||Number(permit.cap_cents)!==3)throw Error('Permit identity mismatch');
 const state:any={id,match,cap:3,startedAt:new Date().toISOString()};
 await writeFile(path,JSON.stringify(state,null,2));
 checked(await db().from('qa_single_intro_authorizations').update({started_at:state.startedAt,closed_at:null}).eq('id',id));
 try{
  if(!await claimIntro(scope,match))throw Error('Introduction already leased; no provider call');
  const text=await providerForScope(scope).writeIntro({dream:m.dream,give:m.give});
  await saveIntro(match,text);state.finishedAt=new Date().toISOString();
 }catch(e){state.error=e instanceof Error?e.message:'Unknown failure';await releaseIntro(match);throw e;}
 finally{
  checked(await db().from('qa_single_intro_authorizations').update({closed_at:new Date().toISOString()}).eq('id',id));
  state.committed=await rpc('single_intro_committed',{p_id:id});
  await writeFile(path,JSON.stringify(state,null,2));console.log(JSON.stringify(state));
 }
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Introduction stopped');process.exitCode=1;});
