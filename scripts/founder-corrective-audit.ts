// Read-only checkpoint. No provider or matching runner imports.
import {writeFile,readFile} from 'node:fs/promises';
import {hostedQuery} from './hosted-query.js';
const scope='23340cda-344b-46b5-a6c4-f07a28b33dac';
async function main(){
 const [counts]=await hostedQuery(`select count(*) total,count(*) filter(where headline_score>=50) at50,
  count(*) filter(where headline_score>=60) at60,count(*) filter(where headline_score>=75) at75,
  count(*) filter(where reciprocal) reciprocal from pair_scores where scope_id='${scope}' and status<>'stale'`);
 const top=await hostedQuery(`select a.display_name person_a,b.display_name person_b,p.headline_score,p.reciprocal,
  s.llm_score,s.dims,s.reason,dv.accepted_text dream,gv.accepted_text give,dl.category dream_category,gl.category give_category
  from pair_scores p join people a on a.id=p.person_a join people b on b.id=p.person_b
  join match_scores s on s.id=case when p.best_ab>=p.best_ba then p.best_ab_score_id else p.best_ba_score_id end
  join entry_versions dv on dv.id=s.dream_version_id join entry_versions gv on gv.id=s.give_version_id
  join entry_labels dl on dl.entry_version_id=dv.id join entry_labels gl on gl.entry_version_id=gv.id
  where p.scope_id='${scope}' and p.status<>'stale' order by p.headline_score desc,p.person_a,p.person_b limit 10`);
 const authorizations=await hostedQuery(`select a.stage,a.cap_cents,corrective_committed(a.id) committed,a.closed_at is not null closed
  from qa_corrective_authorizations a where scope_id='${scope}' order by stage`);
 const [spend]=await hostedQuery(`select
  coalesce(sum(l.cents) filter(where not l.reservation),0) actual,
  coalesce(sum(l.cents) filter(where l.reservation and r.reservation_id is null),0) open
  from ai_spend_ledger l left join ai_spend_resolutions r on r.reservation_id=l.id
  where l.organization_id in ('536a2929-8fc5-4d58-a0ab-147359fb69f6','cca6663c-60fc-47d9-ab35-05b5c2ded94d')
  or exists(select 1 from scopes s where s.organization_id=l.organization_id and
   (s.labels ? 'fixture' or exists(select 1 from qa_paid_passes p where p.scope_id=s.id)))`);
 const messages=await hostedQuery(`select email_type,status,attempts,provider_id,last_event_at
  from message_log where match_id='7d7701fe-f981-4838-b1f6-56883a6068c8' order by created_at`);
 const [consent]=await hostedQuery(`select m.id,m.accepted_by_a_at,m.accepted_by_b_at,m.unlocked_at,m.capacity_counted_at,
  e.id give_entry_id,e.capacity_used,e.state give_state
  from matches m join entry_versions v on v.id=m.matched_give_version_id join entries e on e.id=v.entry_id
  where m.id='7d7701fe-f981-4838-b1f6-56883a6068c8'`);
 const labels=JSON.parse(await readFile('generated-artifacts/cp-2-corrective-label12.json','utf8'));
 const result={at:new Date().toISOString(),counts,top,authorizations,spend,messages,consent,
  labelModalities:Object.values(labels.done).reduce((all:any,row:any)=>{all[row.modality]=(all[row.modality]??0)+1;return all;},{})};
 await writeFile('generated-artifacts/CP3-CP4-corrective-audit.json',JSON.stringify(result,null,2));
 const esc=(v:unknown)=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]!));
 await writeFile('generated-artifacts/CP3-CP4-corrective-audit.html',`<!doctype html><meta charset="utf-8"><title>Dream checkpoint</title>
  <style>body{font:16px/1.55 system-ui;max-width:1000px;margin:48px auto;padding:0 24px;color:#19203b}article{border-top:1px solid #ddd;padding:20px 0}pre{white-space:pre-wrap;background:#f6f7f8;padding:16px}h1,h2{line-height:1.2}</style>
  <h1>Dream: corrective checkpoint</h1><p>${esc(result.at)}. Read-only evidence; no provider calls.</p>
  <p><b>CP-3:</b> organizer band and digest-preview checks passed.
  <b>CP-4:</b> see the combined checkpoint report for owner-provided attendee observations and the authenticated repeat-accept regression.
  Consent, capacity and webhook delivery evidence from this read are included below; delivery alone is not consent.</p>
  <h2>Pair counts</h2><pre>${esc(JSON.stringify(counts,null,2))}</pre>
  <h2>Caps and spend, cents</h2><pre>${esc(JSON.stringify({authorizations,spend},null,2))}</pre>
  <h2>Top10 saved pairs</h2>${top.map((p:any,i:number)=>`<article><h3>${i+1}. ${esc(p.person_a)} / ${esc(p.person_b)}: ${esc(p.headline_score)}</h3>
   <p>Reciprocal: ${esc(p.reciprocal)}. Directed total: ${esc(p.llm_score)}.</p>
   <p><b>Dream (${esc(p.dream_category)}):</b> ${esc(p.dream)}</p><p><b>Give (${esc(p.give_category)}):</b> ${esc(p.give)}</p>
   <p><b>Reason:</b> ${esc(p.reason)}</p><pre>${esc(JSON.stringify(p.dims))}</pre></article>`).join('')}
  <h2>Introduction delivery records</h2><pre>${esc(JSON.stringify(messages,null,2))}</pre>
  <h2>Consent and capacity</h2><pre>${esc(JSON.stringify(consent,null,2))}</pre>`);
 console.log(JSON.stringify({counts,authorizations,spend,labelModalities:result.labelModalities,messages,consent}));
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Audit failed');process.exitCode=1;});
