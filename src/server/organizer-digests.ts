import {beginOrganizerDigest,claimOrganizerDigests,digestConfigurationIssues,discoverOrganizerDigests,
  finishOrganizerDigest,previewOrganizerDigests,type DigestConfigurationIssue,type DigestDraft,type DigestJob} from './data/organizer-digests.js';
import {resendTransport,type NotificationMail,type NotificationTransport} from './notifications.js';
import {notificationSettings} from './notification-settings.js';

const escape=(text:string)=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const line=(text:string)=>text.replace(/[\r\n]+/g,' ').trim();
export function organizerDigestMail(draft:DigestDraft,settings:ReturnType<typeof notificationSettings>):NotificationMail|null {
  if(draft.pairs.length===0)return null;
  const tab=new URL(`/org/events/${encodeURIComponent(draft.event_legacy_id)}`,settings.matchesUrl);
  tab.searchParams.set('tab','matches');
  const subject=`${draft.pairs.length} new matches in ${line(draft.event_name)}`;
  const text=[...draft.pairs.map(pair=>`${line(pair.name_a)} + ${line(pair.name_b)} (${pair.score})`),'',`View Matches: ${tab.href}`].join('\n');
  const host=line(draft.host).replace(/["<>]/g,' ');
  return {subject,text,html:`<div style="font-family: sans-serif; white-space: pre-wrap">${escape(text)}</div><p><a href="${escape(tab.href)}">View Matches</a></p>`,
    from:`"${host}" <${settings.from}>`,to:[draft.to_email],reply_to:draft.reply_to};
}
export interface DigestDependencies {
  issues:()=>Promise<DigestConfigurationIssue[]>;discover:()=>Promise<number>;claim:()=>Promise<DigestJob[]>;
  begin:typeof beginOrganizerDigest;finish:typeof finishOrganizerDigest;
  transport:NotificationTransport;settings:typeof notificationSettings;
  logFailure:()=>void;logConfigurationIssues:(count:number)=>void;
}
const dependencies:DigestDependencies={
  issues:digestConfigurationIssues,discover:discoverOrganizerDigests,claim:claimOrganizerDigests,
  begin:beginOrganizerDigest,finish:finishOrganizerDigest,transport:resendTransport,settings:notificationSettings,
  logFailure:()=>{process.stderr.write('[digest] delivery processing failed; durable retry retained\n');},
  logConfigurationIssues:count=>{if(count)process.stderr.write(`[digest] ${count} active event(s) need explicit timezone or strictness configuration\n`);},
};
export async function dispatchOrganizerDigests(deps:DigestDependencies=dependencies):Promise<void> {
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
let nextSweepAt=0;
export async function dispatchScheduledDigests():Promise<void> {
  if(Date.now()<nextSweepAt)return;
  nextSweepAt=Date.now()+30000;
  await dispatchOrganizerDigests();
}
// Read-only operations boundary. Never discovers, claims, reserves, sends,
// advances watermarks, or writes message_log. Useful before activation.
export async function dryRunOrganizerDigests(at:string,deps:{
  preview:typeof previewOrganizerDigests;issues:typeof digestConfigurationIssues;settings:typeof notificationSettings;
}={preview:previewOrganizerDigests,issues:digestConfigurationIssues,settings:notificationSettings}){
  const [drafts,issues]=await Promise.all([deps.preview(at),deps.issues()]);
  return {at,issues,drafts:drafts.map(draft=>{
    const mail=organizerDigestMail(draft,deps.settings());
    return {eventId:draft.event_id,organizerId:draft.person_id,timezone:draft.timezone,localDate:draft.local_date,
      dueAt:draft.due_at,pairCount:draft.pairs.length,subject:mail?.subject,text:mail?.text};
  })};
}
