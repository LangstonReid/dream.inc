import {rpc} from './client.js';
import type {NotificationMail} from '../notifications.js';

export interface DigestPair {person_a:string;person_b:string;name_a:string;name_b:string;score:number}
export interface DigestDraft {
  event_id:string;scope_id:string;person_id:string;local_date:string;due_at:string;timezone:string;band:50|60|75;
  event_name:string;event_legacy_id:string;host:string;to_email:string;reply_to:string;pairs:DigestPair[];
}
export interface DigestJob extends DigestDraft {
  id:string;lease_token:string;attempts:number;mail:NotificationMail|null;
}
export interface DigestConfigurationIssue {event_id:string;code:'missing_event_timezone'|'invalid_event_strictness'}
export const previewOrganizerDigests=(at?:string)=>rpc<DigestDraft[]>('preview_organizer_digests',at?{p_at:at}:{});
export const digestConfigurationIssues=()=>rpc<DigestConfigurationIssue[]>('organizer_digest_configuration_issues');
export const discoverOrganizerDigests=()=>rpc<number>('discover_organizer_digests');
export const claimOrganizerDigests=()=>rpc<DigestJob[]>('claim_organizer_digests');
export const beginOrganizerDigest=(job:DigestJob,mail:NotificationMail)=>
  rpc<NotificationMail|null>('begin_organizer_digest',{p_id:job.id,p_lease:job.lease_token,p_mail:mail});
export const finishOrganizerDigest=(job:DigestJob,status:'submitted'|'failed',providerId?:string)=>
  rpc<void>('finish_organizer_digest',{p_id:job.id,p_lease:job.lease_token,p_status:status,p_provider_id:providerId??null});
