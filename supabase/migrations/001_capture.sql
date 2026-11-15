-- Dream capture-only backend. Run explicitly, never from application startup.
begin;
create table public.dream_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}' check (octet_length(data::text) < 40000),
  updated_at timestamptz not null default now()
);
create table public.dream_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}' check (octet_length(data::text) < 150000),
  updated_at timestamptz not null default now()
);
create table public.dream_events (
  id text primary key check (length(id) between 1 and 100),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  token text not null unique check (token ~ '^[a-z0-9][a-z0-9-]{2,79}$'),
  active boolean not null default true,
  data jsonb not null check (octet_length(data::text) < 150000 and data->>'name' <> '' and data->>'id' = id and data->>'token' = token),
  updated_at timestamptz not null default now()
);
create index dream_events_owner on public.dream_events(owner_id);
create table public.dream_memberships (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id text not null references public.dream_events(id) on delete cascade,
  data jsonb not null check (octet_length(data::text) < 60000),
  first_name text not null,
  last_name text not null,
  email text not null,
  updated_at timestamptz not null default now(),
  primary key(user_id,event_id)
);
create index dream_memberships_event on public.dream_memberships(event_id);

create function public.dream_owns_event(event_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.dream_events where id=event_key and owner_id=auth.uid());
$$;
create function public.dream_joined_event(event_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.dream_memberships where event_id=event_key and user_id=auth.uid());
$$;
alter table public.dream_profiles enable row level security;
alter table public.dream_preferences enable row level security;
alter table public.dream_events enable row level security;
alter table public.dream_memberships enable row level security;
create policy profiles_own on public.dream_profiles for all to authenticated using (id=auth.uid()) with check(id=auth.uid());
create policy preferences_own on public.dream_preferences for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy events_read on public.dream_events for select to authenticated using(owner_id=auth.uid() or public.dream_joined_event(id));
create policy events_insert on public.dream_events for insert to authenticated with check(owner_id=auth.uid());
create policy events_update on public.dream_events for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy members_read on public.dream_memberships for select to authenticated using(user_id=auth.uid() or public.dream_owns_event(event_id));
-- All membership writes go through the validated RPC; no direct writes granted.
grant select,insert,update on public.dream_profiles,public.dream_preferences,public.dream_events to authenticated;
grant select on public.dream_memberships to authenticated;
revoke all on public.dream_profiles,public.dream_preferences,public.dream_events,public.dream_memberships from anon;

create function public.dream_invite(invite_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select data || jsonb_build_object('active',active) from public.dream_events
  where token=invite_key or id=invite_key limit 1;
$$;
revoke all on function public.dream_invite(text) from public;
grant execute on function public.dream_invite(text) to anon,authenticated;

create function public.dream_save_membership(event_key text, member_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := auth.uid();
  account_data jsonb;
  clean jsonb;
  actual_email text;
begin
  if who is null then raise exception 'Sign in to save your profile'; end if;
  if not exists(select 1 from public.dream_events where id=event_key and
    (active or public.dream_joined_event(event_key))) then raise exception 'This event is not accepting new profiles'; end if;
  select data into account_data from public.dream_profiles where id=who;
  select email into actual_email from auth.users where id=who;
  if coalesce(account_data->>'firstName','')='' or coalesce(account_data->>'lastName','')='' then
    raise exception 'Add your first and last name before saving'; end if;
  if jsonb_typeof(member_data#>'{profile,dreams}') is distinct from 'array'
    or jsonb_typeof(member_data#>'{profile,gives}') is distinct from 'array' then
    raise exception 'Dreams and gives must be lists'; end if;
  if jsonb_array_length(member_data#>'{profile,dreams}') not between 3 and 5 then raise exception 'Select 3 to 5 dreams'; end if;
  if jsonb_array_length(member_data#>'{profile,gives}') < 3 then raise exception 'Keep at least 3 gives'; end if;
  if exists(select 1 from jsonb_array_elements((member_data#>'{profile,dreams}') || (member_data#>'{profile,gives}')) item
    where length(btrim(coalesce(item->>'text',''))) < 3 or length(item->>'text') > 2000) then
    raise exception 'Each dream and give needs 3 to 2000 characters'; end if;
  -- Never store raw background, private answers, uploaded resume bytes, or match actions.
  clean := jsonb_build_object(
    'eventId',event_key,
    'completedAt',coalesce((select data->>'completedAt' from public.dream_memberships where user_id=who and event_id=event_key),now()::text),
    'mode',case when member_data->>'mode'='coaching' then 'coaching' else 'typed' end,
    'profile',jsonb_build_object(
      'northStar',member_data#>>'{profile,northStar}',
      'dreams',member_data#>'{profile,dreams}','gives',member_data#>'{profile,gives}',
      'givesStatus','ready','givesBannerSeen',coalesce(member_data#>'{profile,givesBannerSeen}','false'),
      'linkedin',member_data#>>'{profile,linkedin}','links',member_data#>'{profile,links}',
      'visibility',member_data#>'{profile,visibility}','updatedAt',now()),
    'dismissed','[]'::jsonb,'dismissedTopics','[]'::jsonb,'accepted','{}'::jsonb);
  insert into public.dream_memberships(user_id,event_id,data,first_name,last_name,email)
    values(who,event_key,clean,left(account_data->>'firstName',100),left(account_data->>'lastName',100),actual_email)
  on conflict(user_id,event_id) do update set data=excluded.data,first_name=excluded.first_name,last_name=excluded.last_name,email=excluded.email,updated_at=now();
end;
$$;
revoke all on function public.dream_save_membership(text,jsonb) from public;
grant execute on function public.dream_save_membership(text,jsonb) to authenticated;

create function public.dream_delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if exists(select 1 from public.dream_events where owner_id=auth.uid()) then
    raise exception 'This account owns events. Contact your administrator before deleting it.'; end if;
  delete from auth.users where id=auth.uid();
end;
$$;
revoke all on function public.dream_delete_account() from public;
grant execute on function public.dream_delete_account() to authenticated;
revoke all on function public.dream_owns_event(text),public.dream_joined_event(text) from public;
grant execute on function public.dream_owns_event(text),public.dream_joined_event(text) to authenticated;
commit;
