import { checked,db,rpc } from './client.js';
import {providerMode} from '../config.js';
export interface Job {id:string;kind:'score_entry'|'relabel_entry'|'recompute_pairs'|'retry_score_batches';entry_id:string|null;scope_id:string;attempts:number;lease_token:string}
export async function claimJob():Promise<Job|undefined>{return (await rpc<Job[]>('claim_scoring_job',{p_provider:providerMode()}))[0];}
export interface WorkerHealth {last_claim_at:string|null;queued:number;running:number;failed:number}
export async function workerHealth():Promise<WorkerHealth>{return rpc<WorkerHealth>('matching_worker_health');}
export async function finishJob(job:Job,error?:string,retryAfterMs=600_000) {
  const failed=!!error&&error!=='provider_retry'&&job.attempts>=3;
  // No attendee text or upstream response is stored in job errors.
  const seconds=Number.isFinite(retryAfterMs)?Math.max(600,Math.ceil(retryAfterMs/1000)):600;
  const safeError=error==='provider_retry'?(seconds===600?'provider_retry':`provider_retry:${seconds}`):
    error==='budget'?'budget':error?'job processing failed':null;
  return rpc('finish_scoring_job',{p_id:job.id,p_lease:job.lease_token,p_error:safeError,p_failed:failed});
}
export async function renewJob(job:Job) {
  checked(await db().from('scoring_jobs').update({locked_at:new Date().toISOString()})
    .eq('id',job.id).eq('lease_token',job.lease_token).eq('status','running'));
}
export async function adminMetrics(){
  return rpc('matching_admin_metrics');
}
export async function enqueueIntroRetry(scope:string) {return rpc('enqueue_scoring',{p_kind:'recompute_pairs',p_entry:null,p_scope:scope,p_reason:'intro retry'});}
