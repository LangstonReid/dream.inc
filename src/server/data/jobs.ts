import { checked,db,rpc } from './client.js';
export interface Job {id:string;kind:'score_entry'|'relabel_entry'|'recompute_pairs';entry_id:string|null;scope_id:string;attempts:number;lease_token:string}
export async function claimJob():Promise<Job|undefined>{return (await rpc<Job[]>('claim_scoring_job'))[0];}
export async function finishJob(job:Job,error?:string) {
  const failed=!!error&&job.attempts>=3;
  // No attendee text or upstream response is stored in job errors.
  const safeError=error==='budget'?'budget':error?'job processing failed':null;
  return rpc('finish_scoring_job',{p_id:job.id,p_lease:job.lease_token,p_error:safeError,p_failed:failed});
}
export async function adminMetrics(){
  return rpc('matching_admin_metrics');
}
export async function enqueueIntroRetry(scope:string) {return rpc('enqueue_scoring',{p_kind:'recompute_pairs',p_entry:null,p_scope:scope,p_reason:'intro retry'});}
