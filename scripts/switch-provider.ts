import {randomUUID} from 'node:crypto';
import {providerSwitchInventory,providerSwitchPlan,refreshProviderVersion,beginProviderSwitch,finishProviderSwitch} from '../src/server/data/provider-switch.js';
import {workerHealth} from '../src/server/data/jobs.js';
import {SCORING_MODEL,LABEL_MODEL,EMBEDDING_MODEL,OPENAI_EMBEDDING_SPACE} from '../src/server/ai/models.js';
import {rpc} from '../src/server/data/client.js';

class OperatorError extends Error {}
async function main(){
  const inventory=await providerSwitchInventory(),pending=inventory.filter(e=>!e.ready);
  const plan=await providerSwitchPlan(pending);
  console.log(JSON.stringify({mode:process.argv.includes('--confirm')?'confirmation requested':'estimate only',
    scoringModel:SCORING_MODEL,labelModel:LABEL_MODEL,embeddingModel:EMBEDDING_MODEL,embeddingSpace:OPENAI_EMBEDDING_SPACE,
    currentNonDeletedVersions:inventory.length,versionsToConvert:pending.length,
    typedVersions:pending.filter(e=>Object.values(e.version.slots).some(s=>s.source==='typed')).length,
    estimatedMigrationUpperBoundCents:plan.reduce((n,p)=>n+p.estimated_cents,0),organizations:plan},null,2));
  console.log('Estimate includes up to four label attempts (transport plus validation retries) and two embedding attempts. Future scoring is charged separately within each organization budget.');
  if(!process.argv.includes('--confirm')){console.log('No paid calls made. Add --confirm only after configuring AI_PROVIDER and OPENAI_API_KEY.');return;}
  if(process.env.AI_PROVIDER!=='openai')throw new OperatorError('AI_PROVIDER must be openai to confirm a provider switch. Nothing paid was started.');
  if(!process.env.OPENAI_API_KEY)throw new OperatorError('OPENAI_API_KEY is required. Nothing paid was started.');
  if(plan.some(p=>p.remaining_cents===undefined||p.estimated_cents>p.remaining_cents))
    throw new OperatorError('The conservative migration estimate exceeds an organization budget. Review the printed plan before raising its budget.');
  const lease=randomUUID();await beginProviderSwitch(lease);
  let success=false;
  try{
    let health=await workerHealth(),waits=0;
    while(health.running>0){
      if(++waits>360)throw new OperatorError('Existing workers did not finish within six minutes. No paid conversion was started; retry later.');
      if(waits%5===0){
        await beginProviderSwitch(lease);
        await rpc('recover_switch_jobs',{p_lease:lease});
      }
      await new Promise(r=>setTimeout(r,1000));health=await workerHealth();
    }
    for(let i=0;i<pending.length;i++){
      await beginProviderSwitch(lease);
      await refreshProviderVersion(lease,pending[i]);
      console.log(`Converted ${i+1}/${pending.length} current versions.`);
    }
    await finishProviderSwitch(lease,true);success=true;
    console.log('Conversion complete. All active entries were queued; only OpenAI-configured workers can claim them. Restart the server if its environment changed.');
  }finally{if(!success)await finishProviderSwitch(lease,false);}
}
main().catch(error=>{
  console.error(error instanceof OperatorError?error.message:'Provider switch failed safely. Check database/provider connectivity, budget, or concurrent edits; rerun to resume.');
  process.exitCode=1;
});
