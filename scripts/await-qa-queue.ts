import {db,checked} from '../src/server/data/client.js';
import {setTimeout} from 'node:timers/promises';

async function main(){
 const scopes=checked(await db().from('scopes').select('id')
  .eq('organization_id','536a2929-8fc5-4d58-a0ab-147359fb69f6')
  .contains('labels',{fixture:'dream-qa-v1'}));
 if(!scopes?.length)throw new Error('Missing QA scope');
 const deadline=Date.now()+45*60_000;
 while(Date.now()<deadline){
  const rows=checked(await db().from('scoring_jobs').select('status')
   .in('scope_id',scopes.map(s=>s.id)).limit(10000))??[];
  const count=(status:string)=>rows.filter(j=>j.status===status).length;
  const status={queued:count('queued'),running:count('running'),done:count('done'),failed:count('failed')};
  console.log(JSON.stringify({at:new Date().toISOString(),...status}));
  if(!status.queued&&!status.running){
   console.log(status.failed?'Queue drained with failed jobs.':'Queue drained successfully.');
   return;
  }
  await setTimeout(30_000);
 }
 throw new Error('Monitoring limit reached; queued work may still be processing');
}
main().catch(error=>{
 console.error(error instanceof Error&&error.message.startsWith('Monitoring limit')
  ?error.message:'Queue monitoring stopped; inspect job status before reporting completion.');
 process.exitCode=1;
});
