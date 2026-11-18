import {rpc} from './client.js';

export interface LaunchHealth {
  healthy:boolean;
  stuckJobs:number;
  recentFailedJobs:number;
  webhookStale:boolean;
  lowBudgetOrganizations:number;
}
// Counts only. Never return organization IDs, recipients or matching content
// from the public uptime endpoint.
export function launchHealth():Promise<LaunchHealth> {
  return rpc<LaunchHealth>('launch_readiness_health');
}
