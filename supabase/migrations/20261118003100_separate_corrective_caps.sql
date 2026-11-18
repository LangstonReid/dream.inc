-- PREPARED corrective authorizations. This migration does not open a stage,
-- reopen the original pass or grant permission to call a provider.
create table public.qa_corrective_authorizations(
 id uuid primary key default gen_random_uuid(),
 scope_id uuid not null references public.scopes(id)
  check(scope_id='23340cda-344b-46b5-a6c4-f07a28b33dac'::uuid),
 stage text not null check(stage in ('label12','score_new')),
 cap_cents numeric not null,
 started_at timestamptz,
 closed_at timestamptz default now(),
 unique(scope_id,stage),
 check((stage='label12' and cap_cents=5) or (stage='score_new' and cap_cents=25)),
 check(started_at is not null or closed_at is not null)
);
create unique index corrective_one_open on public.qa_corrective_authorizations(scope_id) where closed_at is null;
create table public.qa_corrective_reservations(
 reservation_id uuid primary key references public.ai_spend_ledger(id),
 authorization_id uuid not null references public.qa_corrective_authorizations(id)
);
alter table public.qa_corrective_authorizations enable row level security;
alter table public.qa_corrective_reservations enable row level security;
revoke all on public.qa_corrective_authorizations,public.qa_corrective_reservations from public,anon,authenticated;
grant select,insert,update on public.qa_corrective_authorizations to service_role;
grant select,insert on public.qa_corrective_reservations to service_role;
create trigger corrective_links_immutable before update or delete on public.qa_corrective_reservations
 for each row execute function public.reject_history_change();

create function public.corrective_committed(p_id uuid) returns numeric
language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(sum(coalesce(a.cents,case when r.outcome='rejected' then 0 else l.cents end)),0)
 from qa_corrective_reservations q join ai_spend_ledger l on l.id=q.reservation_id
 left join ai_spend_ledger a on a.reservation_id=l.id and not a.reservation
 left join ai_spend_resolutions r on r.reservation_id=l.id where q.authorization_id=p_id
$$;
revoke all on function public.corrective_committed(uuid) from public,anon,authenticated;
grant execute on function public.corrective_committed(uuid) to service_role;

alter function public.reserve_spend(uuid,text,text,numeric) rename to reserve_spend_before_corrective;
revoke all on function public.reserve_spend_before_corrective(uuid,text,text,numeric) from public,anon,authenticated,service_role;
create function public.reserve_spend(p_scope uuid,p_kind text,p_model text,p_cents numeric) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare permit qa_corrective_authorizations; org uuid; committed numeric; rid uuid;
begin
 if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
 if not exists(select 1 from qa_corrective_authorizations where scope_id=p_scope and closed_at is null) then
  return reserve_spend_before_corrective(p_scope,p_kind,p_model,p_cents);
 end if;
 perform pg_advisory_xact_lock(hashtextextended('dream-all-qa-budget-300c',0));
 select * into permit from qa_corrective_authorizations where scope_id=p_scope and closed_at is null for update;
 if permit.id is null or permit.started_at is null
  or (permit.stage='label12' and p_kind<>'label') or (permit.stage='score_new' and p_kind<>'score')
  or p_model<>'gpt-5-mini-2025-08-07' then raise exception 'budget: corrective stage/kind mismatch'; end if;
 if exists(select 1 from qa_paid_passes where scope_id=p_scope and closed_at is null) then
  raise exception 'budget: original pass must remain closed';
 end if;
 if p_cents is null or p_cents<=0 or corrective_committed(permit.id)+p_cents>permit.cap_cents then
  raise exception 'budget: independent corrective cap';
 end if;
 select coalesce(sum(l.cents),0) into committed from ai_spend_ledger l
  left join ai_spend_resolutions r on r.reservation_id=l.id
  where (not l.reservation or r.reservation_id is null) and
   (l.organization_id in ('536a2929-8fc5-4d58-a0ab-147359fb69f6'::uuid,
    'cca6663c-60fc-47d9-ab35-05b5c2ded94d'::uuid)
    or exists(select 1 from scopes s where s.organization_id=l.organization_id and
     (s.labels ? 'fixture' or exists(select 1 from qa_paid_passes p where p.scope_id=s.id))));
 if committed+p_cents>300 then raise exception 'budget: aggregate QA cap'; end if;
 -- The ordinary organization guard still applies, but the prior pass cap is
 -- not incorrectly charged with these separately authorized stage amounts.
 rid:=reserve_spend_before_mvp(p_scope,p_kind,p_model,p_cents);
 insert into qa_corrective_reservations(reservation_id,authorization_id) values(rid,permit.id);
 return rid;
end $$;
revoke all on function public.reserve_spend(uuid,text,text,numeric) from public,anon,authenticated;
grant execute on function public.reserve_spend(uuid,text,text,numeric) to service_role;
notify pgrst,'reload schema';
