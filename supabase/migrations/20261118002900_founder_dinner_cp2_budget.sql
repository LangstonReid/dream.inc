-- Exactly one owner-authorized Founder dinner pass, not a new default.
alter table public.qa_paid_passes drop constraint qa_paid_passes_cap_cents_check;
alter table public.qa_paid_passes add constraint qa_paid_passes_cap_cents_check check (
 cap_cents>0 and (cap_cents<=40 or (
  cap_cents<=60 and id='38efb545-d95c-4159-b6ee-d58bbc577ada'::uuid
  and scope_id='6a46bae6-f99c-4ae2-a6c2-3fece8e824d9'::uuid
  and campaign='mvp-a-2026-11-17' and pass_number=1
 ) or (
  cap_cents<=50 and id='dab21e6a-e5ab-4c68-a810-a2998fba53b4'::uuid
  and scope_id='23340cda-344b-46b5-a6c4-f07a28b33dac'::uuid
  and campaign='founder-dinner-cp2-2026-11-18' and pass_number=1
 ))
);

create or replace function public.reserve_spend(p_scope uuid,p_kind text,p_model text,p_cents numeric) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare org uuid; pass qa_paid_passes; spent numeric; total numeric; qa boolean;
begin
 if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
 select organization_id into org from scopes where id=p_scope;
 select org in ('536a2929-8fc5-4d58-a0ab-147359fb69f6'::uuid,
   'cca6663c-60fc-47d9-ab35-05b5c2ded94d'::uuid)
   or exists(select 1 from scopes s where s.organization_id=org and
    (s.labels ? 'fixture' or exists(select 1 from qa_paid_passes p where p.scope_id=s.id)))
 into qa;
 -- Cross-organization serialization BEFORE the ordinary organization lock.
 -- Settlement only reduces reserved liability under the existing bounded
 -- request estimates; unknown reservations are never released here.
 if qa then
  perform pg_advisory_xact_lock(hashtextextended('dream-all-qa-budget-300c',0));
  select coalesce(sum(l.cents),0) into total from ai_spend_ledger l
   left join ai_spend_resolutions r on r.reservation_id=l.id
   where (not l.reservation or r.reservation_id is null) and
    (l.organization_id in ('536a2929-8fc5-4d58-a0ab-147359fb69f6'::uuid,
      'cca6663c-60fc-47d9-ab35-05b5c2ded94d'::uuid)
     or exists(select 1 from scopes s where s.organization_id=l.organization_id and
      (s.labels ? 'fixture' or exists(select 1 from qa_paid_passes p where p.scope_id=s.id))));
  if p_cents is null or p_cents<=0 or total+p_cents>300 then raise exception 'budget: aggregate QA cap'; end if;
 end if;
 perform 1 from organizations where id=org for update;
 select * into pass from qa_paid_passes where scope_id=p_scope and closed_at is null;
 if p_scope='23340cda-344b-46b5-a6c4-f07a28b33dac'::uuid and
  (pass.id is null or pass.id<>'dab21e6a-e5ab-4c68-a810-a2998fba53b4'::uuid
   or pass.campaign<>'founder-dinner-cp2-2026-11-18' or pass.pass_number<>1 or pass.cap_cents<>50) then
  raise exception 'budget: no authorized Founder dinner pass';
 end if;
 if exists(select 1 from qa_paid_passes where scope_id=p_scope) then
  if pass.id is null then raise exception 'budget: no authorized QA pass'; end if;
  select coalesce(sum(l.cents),0) into spent from ai_spend_ledger l
   left join ai_spend_resolutions r on r.reservation_id=l.id
   where l.organization_id=org and ((not l.reservation and l.created_at>=pass.started_at)
    or (l.reservation and r.reservation_id is null));
  select coalesce(sum(l.cents),0) into total from ai_spend_ledger l
   left join ai_spend_resolutions r on r.reservation_id=l.id
   where l.organization_id=org and (not l.reservation or r.reservation_id is null);
  if spent+p_cents>pass.cap_cents or total+p_cents>300 then raise exception 'budget'; end if;
 end if;
 return reserve_spend_before_mvp(p_scope,p_kind,p_model,p_cents);
end $$;
notify pgrst,'reload schema';
