import {setTimeout} from 'node:timers/promises';
import {providerMode,databaseConfig} from '../config.js';
import {claimJob,finishJob} from '../data/jobs.js';
import {processJob} from '../matching/pipeline.js';
import {dispatchNotifications} from '../notifications.js';

interface TickDependencies {
  claimJob: typeof claimJob;
  finishJob: typeof finishJob;
  processJob: typeof processJob;
  dispatchNotifications: typeof dispatchNotifications;
  logNotificationFailure: (error: unknown) => void;
}
const dependencies:TickDependencies={
  claimJob,finishJob,processJob,dispatchNotifications,
  logNotificationFailure(error){
    const category=error instanceof Error?error.name:'Unknown error';
    console.error(`[worker] notification dispatch failed (${category}); scoring will continue`);
  },
};

export async function tick(deps:TickDependencies=dependencies){
  const job=await deps.claimJob();
  if(job){
    try{await deps.processJob(job);await deps.finishJob(job);}
    catch(error){await deps.finishJob(job,error instanceof Error&&error.message==='budget'?'budget':'processing');}
  }
  try{await deps.dispatchNotifications();}
  catch(error){deps.logNotificationFailure(error);}
  return !!job;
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
