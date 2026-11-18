import {beginOrganizerDigest,digestConfigurationIssues,
  finishOrganizerDigest,previewOrganizerDigests,type DigestConfigurationIssue,type DigestDraft,type DigestJob} from './data/organizer-digests.js';
import type {NotificationMail,NotificationTransport} from './notifications.js';
import {notificationSettings} from './notification-settings.js';

const escape=(text:string)=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const line=(text:string)=>text.replace(/[\r\n]+/g,' ').trim();
export function organizerDigestMail(draft:DigestDraft,settings:ReturnType<typeof notificationSettings>):NotificationMail|null {
  if(draft.pairs.length===0)return null;
  const tab=new URL(`/org/events/${encodeURIComponent(draft.event_legacy_id)}`,settings.matchesUrl);
  tab.searchParams.set('tab','matches');
  const subject=`${draft.pairs.length} new matches in ${line(draft.event_name)}`;
  const text=[...draft.pairs.map(pair=>`${[line(pair.name_a),line(pair.name_b)].sort().join(' + ')} (${pair.score})`),'',`View Matches: ${tab.href}`].join('\n');
  const host=line(draft.host).replace(/["<>]/g,' ');
  return {subject,text,html:`<div style="font-family: sans-serif; white-space: pre-wrap">${escape(text)}</div><p><a href="${escape(tab.href)}">View Matches</a></p>`,
    from:`"${host}" <${settings.from}>`,to:[draft.to_email],reply_to:draft.reply_to};
}
export interface DigestDependencies {
  offlineOnly:true;
  issues:()=>Promise<DigestConfigurationIssue[]>;discover:()=>Promise<number>;claim:()=>Promise<DigestJob[]>;
  begin:typeof beginOrganizerDigest;finish:typeof finishOrganizerDigest;
  transport:NotificationTransport;settings:typeof notificationSettings;
  logFailure:()=>void;logConfigurationIssues:(count:number)=>void;
}
// Offline queue exercise only. There is deliberately no default transport or
// production caller. Phase 3 authorizes previews, never organizer delivery.
export async function dispatchOrganizerDigests(deps:DigestDependencies):Promise<void> {
  if(deps?.offlineOnly!==true)throw Error('Organizer digest delivery is disabled; only dry runs are authorized');
  deps.logConfigurationIssues((await deps.issues()).length);
  await deps.discover();
  for(const job of await deps.claim()){
    try{
      // Preserve the exact payload, sender, origin and recipient on retries.
      // The persisted payload wins even if event branding or env changes.
      const candidate=job.mail??organizerDigestMail(job,deps.settings());
      if(!candidate)throw Error('Empty digest cannot be sent');
      const mail=await deps.begin(job,candidate);
      if(!mail)continue;
      const providerId=await deps.transport(mail,`dream-organizer-digest-${job.id}`);
      await deps.finish(job,'submitted',providerId);
    }catch{
      deps.logFailure();
      try{await deps.finish(job,'failed');}catch{deps.logFailure();}
    }
  }
}
// Read-only operations boundary. Never discovers, claims, reserves, sends,
// advances watermarks, or writes message_log. Useful before activation.
export async function dryRunOrganizerDigests(at:string,deps:{
  preview:typeof previewOrganizerDigests;issues:typeof digestConfigurationIssues;settings:typeof notificationSettings;
}={preview:previewOrganizerDigests,issues:digestConfigurationIssues,settings:notificationSettings}){
  const [drafts,issues]=await Promise.all([deps.preview(at),deps.issues()]);
  return {mode:'dry-run' as const,externalDeliveryEnabled:false as const,at,issues,drafts:drafts.map(draft=>{
    const mail=organizerDigestMail(draft,deps.settings());
    return {eventId:draft.event_id,organizerId:draft.person_id,timezone:draft.timezone,localDate:draft.local_date,
      dueAt:draft.due_at,pairCount:draft.pairs.length,subject:mail?.subject,text:mail?.text};
  })};
}
export const digestSchedulePolicy=()=>({
  enabled:true,mode:'dry-run' as const,externalDeliveryEnabled:false as const,pollIntervalMs:30000,
});
export type DigestDryRun=Awaited<ReturnType<typeof dryRunOrganizerDigests>>;
export function createDryRunDigestSchedule(deps:{
  now:()=>number;preview:(at:string)=>Promise<DigestDryRun>;
  log:(summary:{mode:'dry-run';drafts:number;issues:number;pairCounts:number[]})=>void;
}){
  let nextSweepAt=0;
  const observed=new Map<string,string>();
  return async()=>{
    const now=deps.now();
    if(now<nextSweepAt)return;
    nextSweepAt=now+digestSchedulePolicy().pollIntervalMs;
    const report=await deps.preview(new Date(now).toISOString());
    const newDrafts=report.drafts.filter(draft=>{
      const key=`${draft.eventId}:${draft.organizerId}`,day=observed.get(key);
      if(day===draft.localDate)return false;
      observed.set(key,draft.localDate);
      return true;
    });
    // Runtime logs contain counts only, not names, email addresses or bodies.
    if(newDrafts.length||report.issues.length)deps.log({mode:'dry-run',drafts:newDrafts.length,
      issues:report.issues.length,pairCounts:newDrafts.map(d=>d.pairCount)});
  };
}
// Hard-wired read-only schedule. No env flag can turn this into real sends.
// It never discovers/claims rows or mutates watermarks/message_log.
export const dispatchScheduledDigests=createDryRunDigestSchedule({
  now:Date.now,preview:dryRunOrganizerDigests,
  log:summary=>{process.stderr.write(`[digest] dry-run only: ${summary.drafts} draft(s), ${summary.issues} configuration issue(s); external delivery disabled\n`);},
});
