alter table public.scopes add column matching_min_members integer
  check (matching_min_members > 0);
alter table public.events add column archived_at timestamptz,
  add column registration_closed boolean not null default false;

-- An archive is independent from signup state. Preserve old clients' safety
-- by making the public projection inactive when either control is set.
create or replace function public.dream_invite(invite_key text) returns jsonb
language sql stable security definer set search_path='' as $$
  select case when e.archived_at is not null
    then jsonb_build_object('id',e.legacy_id,'token',e.token,'name',e.name,'active',false,'archivedAt',e.archived_at)
    else e.presentation||jsonb_build_object('id',e.legacy_id,'token',e.token,'name',e.name,
      'active',e.active and not e.registration_closed,'registrationClosed',e.registration_closed)
    end
  from public.events e where e.token=invite_key or e.legacy_id=invite_key limit 1
$$;

create or replace function public.capture_join(p_actor uuid,p_event text,p_metadata jsonb) returns uuid
language plpgsql set search_path='' as $$
declare sc uuid;
begin
  select s.id into sc from public.scopes s join public.events e on e.id=s.event_id
  where e.legacy_id=p_event and e.archived_at is null and not e.registration_closed
    and (e.active or exists(select 1 from public.scope_memberships
      where scope_id=s.id and person_id=p_actor and left_at is null))
  for share of e;
  if sc is null then raise exception 'This event is not accepting new profiles'; end if;
  insert into public.scope_memberships(scope_id,person_id,profile_settings) values(sc,p_actor,p_metadata)
    on conflict(scope_id,person_id) do update set profile_settings=excluded.profile_settings,left_at=null;
  return sc;
end $$;

create or replace function public.capture_snapshot(p_actor uuid) returns jsonb
language sql stable set search_path='' as $$
select jsonb_build_object(
 'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.legacy_id,'owner_id',owner.auth_user_id,
    'data',e.presentation||jsonb_build_object('name',e.name,'createdAt',e.created_at,'registrationClosed',e.registration_closed),
    'active',e.active,'token',e.token))
   from public.events e join public.people owner on owner.id=e.owner_id join public.scopes s on s.event_id=e.id
   where e.archived_at is null and (e.owner_id=p_actor or exists(select 1 from public.scope_memberships m
     where m.scope_id=s.id and m.person_id=p_actor and m.left_at is null))),'[]'),
 'members',coalesce((select jsonb_agg(jsonb_build_object('user_id',p.auth_user_id,'event_id',e.legacy_id,
    'data',public.capture_profile_json(p.id,s.id),'first_name',p.first_name,'last_name',p.last_name,'email',p.email))
   from public.scope_memberships m join public.people p on p.id=m.person_id
   join public.scopes s on s.id=m.scope_id join public.events e on e.id=s.event_id
   where m.onboarding_completed_at is not null and m.left_at is null and
     (m.person_id=p_actor or (e.archived_at is null and exists(select 1 from public.scope_memberships own
       where own.scope_id=s.id and own.person_id=p_actor and own.role in ('organizer','host') and own.left_at is null)))),'[]'),
 'profile',(select account_settings from public.people where id=p_actor),
 'preferences',(select preferences from public.people where id=p_actor))
$$;

-- Guard future outbox writes as well as today's pass. Do not rewrite or
-- cancel any earlier notification history. The namespace is fixture-only.
create function dream_private.skip_pizza_fixture_mail() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.people p where p.id=new.person_id
    and p.email like 'pizza-dinner-%@example.invalid') then return null; end if;
  return new;
end $$;
revoke all on function dream_private.skip_pizza_fixture_mail() from public,anon,authenticated,service_role;
create trigger skip_pizza_fixture_mail before insert or update of person_id on public.notification_outbox
  for each row execute function dream_private.skip_pizza_fixture_mail();
create trigger skip_pizza_fixture_confirmation before insert or update of person_id on public.membership_confirmation_outbox
  for each row execute function dream_private.skip_pizza_fixture_mail();

-- Layer a pass limit on the existing immutable ledger without weakening
-- organization caps, QA caps, or their existing reservation functions.
create table public.cohabs_demo_passes (
  scope_id uuid primary key references public.scopes(id),
  cap_cents integer not null check(cap_cents in (20,60)),
  started_at timestamptz not null default now(),
  closed_at timestamptz
);
alter table public.cohabs_demo_passes enable row level security;
revoke all on public.cohabs_demo_passes from public,anon,authenticated;
grant select,insert,update on public.cohabs_demo_passes to service_role;

create function dream_private.guard_cohabs_demo_spend() returns trigger
language plpgsql security definer set search_path='' as $$
declare pass public.cohabs_demo_passes; committed numeric;
begin
  if not new.reservation then return new; end if;
  select * into pass from public.cohabs_demo_passes where scope_id=new.scope_id for update;
  if pass.scope_id is null then return new; end if;
  -- A closed pass does not authorize another label/embed/score run.
  -- The live-account organizer can still choose to send an intro later,
  -- via the normal budget and consent controls, outside this demo pass.
  if pass.closed_at is not null and pass.cap_cents=20 and new.kind='why' then return new; end if;
  if pass.closed_at is not null or new.kind not in ('label','embed','score') then
    raise exception 'budget: Cohabs demo pass does not authorize this request';
  end if;
  select coalesce(sum(l.cents),0) into committed
  from public.ai_spend_ledger l
  left join public.ai_spend_resolutions r on r.reservation_id=l.id
  where l.scope_id=new.scope_id and ((not l.reservation and l.created_at>=pass.started_at)
    or (l.reservation and r.reservation_id is null));
  if new.cents is null or new.cents<=0 or committed+new.cents>pass.cap_cents then
    raise exception 'budget: Cohabs demo pass cap';
  end if;
  return new;
end $$;
revoke all on function dream_private.guard_cohabs_demo_spend() from public,anon,authenticated,service_role;
create trigger guard_cohabs_demo_spend before insert on public.ai_spend_ledger
  for each row execute function dream_private.guard_cohabs_demo_spend();
notify pgrst,'reload schema';
