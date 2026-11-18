-- One owner-approved real event, separate from all QA authorizations.
-- Creating this event through the normal organizer action installs the cap
-- atomically with its scope, before any attendee can save matching entries.
create table public.real_event_trial (
  singleton boolean primary key default true check(singleton),
  scope_id uuid not null unique references public.scopes(id),
  cap_cents numeric not null default 100 check(cap_cents=100),
  started_at timestamptz not null default now(),
  closed_at timestamptz
);
alter table public.real_event_trial enable row level security;
revoke all on public.real_event_trial from public,anon,authenticated;
grant select,insert,update on public.real_event_trial to service_role;

create function dream_private.cap_real_event_trial() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if new.kind='event' and exists(
    select 1 from events e join people p on p.id=e.owner_id
    where e.id=new.event_id and e.name='Real PoD Pizza Dinner' and p.auth_user_id is not null
  ) then
    if new.labels ? 'fixture' then raise exception 'Real trial cannot use a fixture'; end if;
    insert into real_event_trial(scope_id) values(new.id);
  end if;
  return new;
end $$;
revoke all on function dream_private.cap_real_event_trial() from public,anon,authenticated,service_role;
create trigger cap_real_event_trial after insert on public.scopes
for each row execute function dream_private.cap_real_event_trial();

create function public.real_trial_committed(p_scope uuid) returns numeric
language sql stable security definer set search_path=public,pg_temp as $$
  select coalesce(sum(l.cents),0) from ai_spend_ledger l
  left join ai_spend_resolutions r on r.reservation_id=l.id
  where l.scope_id=p_scope and (not l.reservation or r.reservation_id is null)
$$;
revoke all on function public.real_trial_committed(uuid) from public,anon,authenticated;
grant execute on function public.real_trial_committed(uuid) to service_role;

alter function public.reserve_spend(uuid,text,text,numeric) rename to reserve_spend_before_real_trial;
revoke all on function public.reserve_spend_before_real_trial(uuid,text,text,numeric)
  from public,anon,authenticated,service_role;
create function public.reserve_spend(p_scope uuid,p_kind text,p_model text,p_cents numeric) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare trial real_event_trial;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  select * into trial from real_event_trial where scope_id=p_scope for update;
  if trial.scope_id is not null then
    if trial.closed_at is not null then raise exception 'budget: real event trial is closed'; end if;
    if p_cents is null or p_cents<=0 or real_trial_committed(p_scope)+p_cents>trial.cap_cents
      then raise exception 'budget: real event trial 100-cent cap'; end if;
  end if;
  -- Preserve every existing organization, QA, model and reservation guard.
  return reserve_spend_before_real_trial(p_scope,p_kind,p_model,p_cents);
end $$;
revoke all on function public.reserve_spend(uuid,text,text,numeric) from public,anon,authenticated;
grant execute on function public.reserve_spend(uuid,text,text,numeric) to service_role;
notify pgrst,'reload schema';
