-- Owner authorized one introduction explanation, separate from label5/score25.
-- This migration opens no allowance and sends no email.
create table public.qa_single_intro_authorizations(
 id uuid primary key default gen_random_uuid(),
 scope_id uuid not null references public.scopes(id)
  check(scope_id='23340cda-344b-46b5-a6c4-f07a28b33dac'),
 match_id uuid not null unique references public.matches(id)
  check(match_id='7d7701fe-f981-4838-b1f6-56883a6068c8'),
 cap_cents numeric not null default 3 check(cap_cents=3),
 started_at timestamptz,
 closed_at timestamptz default now(),
 check(started_at is not null or closed_at is not null)
);
create unique index qa_one_intro_open on public.qa_single_intro_authorizations(scope_id) where closed_at is null;
create table public.qa_single_intro_reservations(
 reservation_id uuid primary key references public.ai_spend_ledger(id),
 authorization_id uuid not null references public.qa_single_intro_authorizations(id)
);
alter table public.qa_single_intro_authorizations enable row level security;
alter table public.qa_single_intro_reservations enable row level security;
revoke all on public.qa_single_intro_authorizations,public.qa_single_intro_reservations from public,anon,authenticated;
grant select,insert,update on public.qa_single_intro_authorizations to service_role;
grant select,insert on public.qa_single_intro_reservations to service_role;
create trigger single_intro_links_immutable before update or delete on public.qa_single_intro_reservations
 for each row execute function public.reject_history_change();

create function public.single_intro_committed(p_id uuid) returns numeric
language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(sum(coalesce(a.cents,case when r.outcome='rejected' then 0 else l.cents end)),0)
 from qa_single_intro_reservations q join ai_spend_ledger l on l.id=q.reservation_id
 left join ai_spend_ledger a on a.reservation_id=l.id and not a.reservation
 left join ai_spend_resolutions r on r.reservation_id=l.id where q.authorization_id=p_id
$$;
revoke all on function public.single_intro_committed(uuid) from public,anon,authenticated;
grant execute on function public.single_intro_committed(uuid) to service_role;

alter function public.reserve_spend(uuid,text,text,numeric) rename to reserve_spend_before_single_intro;
revoke all on function public.reserve_spend_before_single_intro(uuid,text,text,numeric) from public,anon,authenticated,service_role;
create function public.reserve_spend(p_scope uuid,p_kind text,p_model text,p_cents numeric) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare permit qa_single_intro_authorizations; committed numeric; rid uuid;
begin
 if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
 if not exists(select 1 from qa_single_intro_authorizations where scope_id=p_scope and closed_at is null) then
  return reserve_spend_before_single_intro(p_scope,p_kind,p_model,p_cents);
 end if;
 perform pg_advisory_xact_lock(hashtextextended('dream-all-qa-budget-300c',0));
 select * into permit from qa_single_intro_authorizations where scope_id=p_scope and closed_at is null for update;
 if permit.id is null or permit.started_at is null or p_kind<>'why' or p_model<>'gpt-5-mini-2025-08-07'
  or exists(select 1 from qa_corrective_authorizations where scope_id=p_scope and closed_at is null)
  or exists(select 1 from qa_paid_passes where scope_id=p_scope and closed_at is null)
  or not exists(select 1 from scopes where id=p_scope and matching_paused and labels->>'fixture'='founder-dinner-v1')
  or not exists(select 1 from matches where id=permit.match_id and scope_id=p_scope and intro_text is null
   and intro_claimed_at>now()-interval '10 minutes' and anonymized_at is null and blocked_by is null
   and declined_by_a_at is null and declined_by_b_at is null)
  or exists(select 1 from matches where scope_id=p_scope and id<>permit.match_id and intro_text is null
   and intro_claimed_at>now()-interval '10 minutes')
  then raise exception 'budget: single introduction identity or kind mismatch'; end if;
 if p_cents is null or p_cents<=0 or single_intro_committed(permit.id)+p_cents>permit.cap_cents then
  raise exception 'budget: single introduction cap'; end if;
 select coalesce(sum(l.cents),0) into committed from ai_spend_ledger l
  left join ai_spend_resolutions r on r.reservation_id=l.id
  where (not l.reservation or r.reservation_id is null) and
   (l.organization_id in ('536a2929-8fc5-4d58-a0ab-147359fb69f6'::uuid,
    'cca6663c-60fc-47d9-ab35-05b5c2ded94d'::uuid)
    or exists(select 1 from scopes s where s.organization_id=l.organization_id and
     (s.labels ? 'fixture' or exists(select 1 from qa_paid_passes p where p.scope_id=s.id))));
 if committed+p_cents>300 then raise exception 'budget: aggregate QA cap'; end if;
 rid:=reserve_spend_before_mvp(p_scope,p_kind,p_model,p_cents);
 insert into qa_single_intro_reservations(reservation_id,authorization_id) values(rid,permit.id);
 return rid;
end $$;
revoke all on function public.reserve_spend(uuid,text,text,numeric) from public,anon,authenticated;
grant execute on function public.reserve_spend(uuid,text,text,numeric) to service_role;
notify pgrst,'reload schema';
