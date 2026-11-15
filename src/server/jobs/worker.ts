import {setTimeout} from 'node:timers/promises';
import {providerMode,databaseConfig} from '../config.js';
import {claimJob,finishJob} from '../data/jobs.js';
import {processJob} from '../matching/pipeline.js';
import {dispatchNotifications} from '../notifications.js';

export async function tick(){
  await dispatchNotifications();
  const job=await claimJob();
  if(!job)return false;
  try{await processJob(job);await finishJob(job);}
  catch(error){await finishJob(job,error instanceof Error&&error.message==='budget'?'budget':'processing');}
  return true;
}
export async function runWorker(signal:AbortSignal) {
  providerMode();databaseConfig();
  while(!signal.aborted){
    const started=Date.now();
    try {const worked=await tick();if(!worked)await setTimeout(1000,undefined,{signal});}
    catch {if(!signal.aborted)await setTimeout(3000,undefined,{signal});}
    // Never busy-loop in an unhealthy deployment.
    if(Date.now()-started<10)await setTimeout(10);
  }
}
