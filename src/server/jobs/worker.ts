import {setTimeout} from 'node:timers/promises';
import {providerMode,databaseConfig} from '../config.js';
import {claimJob,finishJob,renewJob} from '../data/jobs.js';
import {ProviderRetryError,OPENAI_RETRY_REVISION} from '../ai/retry.js';
import {processJob} from '../matching/pipeline.js';
import {dispatchNotifications,resendTransport} from '../notifications.js';
import {dispatchEmailLinkReplacements} from '../email-sign-in.js';
import {dispatchScheduledDigests,digestSchedulePolicy} from '../organizer-digests.js';
import {dispatchMembershipConfirmations} from '../membership-confirmations.js';
export const MATCHING_REVISION='score-total-k30-v1-20261118';

interface TickDependencies {
  claimJob: typeof claimJob;
  finishJob: typeof finishJob;
  renewJob?: typeof renewJob;
  processJob: typeof processJob;
  dispatchNotifications: typeof dispatchNotifications;
  dispatchConfirmations?:()=>Promise<void>;
  dispatchEmailLinks?:()=>Promise<void>;
  dispatchDigests?:()=>Promise<void>;
  digestsEnabled?:()=>boolean;
  logNotificationFailure: (error: unknown) => void;
}
const dependencies:TickDependencies={
  claimJob,finishJob,renewJob,processJob,dispatchNotifications,dispatchConfirmations:dispatchMembershipConfirmations,dispatchDigests:dispatchScheduledDigests,
  dispatchEmailLinks:()=>dispatchEmailLinkReplacements(resendTransport),
  // Authorized Phase 3 schedule is read-only, irrespective of delivery flags.
  digestsEnabled:()=>digestSchedulePolicy().enabled,
  logNotificationFailure(error){
    const category=error instanceof Error?error.name:'Unknown error';
    process.stderr.write(`[worker] notification dispatch failed (${category}); scoring will continue\n`);
  },
};

export async function tick(deps:TickDependencies=dependencies){
  const job=await deps.claimJob();
  if(job){
    const heartbeat=deps.renewJob?globalThis.setInterval(()=>{
      void deps.renewJob!(job).catch(deps.logNotificationFailure);
    },60_000):undefined;
    heartbeat?.unref();
    try{await deps.processJob(job);await deps.finishJob(job);}
    catch(error){await deps.finishJob(job,error instanceof ProviderRetryError?'provider_retry':
      error instanceof Error&&error.message.startsWith('budget')?'budget':'processing',
      error instanceof ProviderRetryError?error.retryAfterMs:undefined);}
    finally{if(heartbeat)clearInterval(heartbeat);}
  }
  try{await deps.dispatchNotifications();}
  catch(error){deps.logNotificationFailure(error);}
  try{await deps.dispatchConfirmations?.();}
  catch(error){deps.logNotificationFailure(error);}
  try{await deps.dispatchEmailLinks?.();}
  catch(error){deps.logNotificationFailure(error);}
  try{if((deps.digestsEnabled??(()=>digestSchedulePolicy().enabled))())await deps.dispatchDigests?.();}
  catch(error){deps.logNotificationFailure(error);}
  return !!job;
}
let runningRetryRevision:string|null=null;
let runningMatchingRevision:string|null=null;
export function retryRuntimeHealth(){
  return {retry_revision:OPENAI_RETRY_REVISION,worker_retry_revision:runningRetryRevision,
    matching_revision:MATCHING_REVISION,worker_matching_revision:runningMatchingRevision,
    organizer_digests_enabled:digestSchedulePolicy().externalDeliveryEnabled};
}
export async function runWorker(signal:AbortSignal) {
  providerMode();databaseConfig();
  runningRetryRevision=OPENAI_RETRY_REVISION;
  runningMatchingRevision=MATCHING_REVISION;
  try{
  while(!signal.aborted){
    const started=Date.now();
    try {const worked=await tick();if(!worked)await setTimeout(1000,undefined,{signal});}
    catch {if(!signal.aborted)await setTimeout(3000,undefined,{signal});}
    // Never busy-loop in an unhealthy deployment.
    if(Date.now()-started<10)await setTimeout(10);
  }
  }finally{runningRetryRevision=null;runningMatchingRevision=null;}
}
