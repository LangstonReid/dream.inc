-- Preserve overflow, field ids and ordering without making extra matching slots.
create table public.capture_overflow_entries (
  id uuid primary key default gen_random_uuid(),
  scope_id uuid not null references public.scopes(id), person_id uuid not null references public.people(id),
  side text not null check(side in ('dream','give')), position int not null check(position>3),
  item jsonb not null, created_at timestamptz not null default now(),
  unique(scope_id,person_id,side,position)
);
alter table public.capture_overflow_entries enable row level security;
revoke all on public.capture_overflow_entries from anon,authenticated;
grant all on public.capture_overflow_entries to service_role;
alter table public.entry_versions add column ui_metadata jsonb not null default '{}';

-- Backfill before replacing the old names. No original table or row is deleted.
insert into public.people(auth_user_id,email,display_name,first_name,last_name,account_settings,preferences)
select u.id,lower(u.email),concat_ws(' ',p.data->>'firstName',p.data->>'lastName'),
  coalesce(p.data->>'firstName',''),coalesce(p.data->>'lastName',''),coalesce(p.data,'{}'),coalesce(pr.data,'{}')
from auth.users u left join public.dream_profiles p on p.id=u.id
left join public.dream_preferences pr on pr.user_id=u.id where u.email is not null
on conflict(email) do nothing;
insert into public.organizations(owner_id,name)
select distinct p.id,coalesce(nullif(p.display_name,''),'Community') from public.dream_events ev join public.people p on p.auth_user_id=ev.owner_id;
insert into public.events(legacy_id,organization_id,owner_id,token,name,active,presentation)
select ev.id,o.id,p.id,ev.token,ev.data->>'name',ev.active,ev.data
from public.dream_events ev join public.people p on p.auth_user_id=ev.owner_id join public.organizations o on o.owner_id=p.id;
insert into public.scopes(kind,organization_id,event_id,name,active,branding)
select 'event',organization_id,id,name,active,coalesce(presentation->'branding','{}') from public.events;
insert into public.scopes(kind,organization_id,name)
select 'organization',id,name from public.organizations;
insert into public.scope_memberships(scope_id,person_id,role)
select s.id,o.owner_id,'organizer' from public.scopes s join public.organizations o on o.id=s.organization_id;
insert into public.scope_memberships(scope_id,person_id,joined_at,onboarding_completed_at,profile_settings)
select s.id,p.id,coalesce((m.data->>'completedAt')::timestamptz,now()),coalesce((m.data->>'completedAt')::timestamptz,now()),
  jsonb_build_object('mode',m.data->'mode','profile',(m.data->'profile')-'dreams'-'gives')
from public.dream_memberships m join public.people p on p.auth_user_id=m.user_id
join public.events e on e.legacy_id=m.event_id join public.scopes s on s.event_id=e.id
on conflict(scope_id,person_id) do update set onboarding_completed_at=excluded.onboarding_completed_at,profile_settings=excluded.profile_settings;
do $$
declare r record; ent uuid; ver uuid; side_name text; item jsonb; pos int; slots jsonb;
begin
  for r in select m.data,s.id scope_id,p.id person_id from public.dream_memberships m
    join public.people p on p.auth_user_id=m.user_id join public.events e on e.legacy_id=m.event_id join public.scopes s on s.event_id=e.id
  loop
    foreach side_name in array array['dream','give'] loop
      pos:=0;
      for item in select * from jsonb_array_elements(coalesce(r.data#>array['profile',side_name||'s'],'[]'))
      loop
        pos:=pos+1;
        if pos>3 then
          insert into public.capture_overflow_entries(scope_id,person_id,side,position,item) values(r.scope_id,r.person_id,side_name,pos,item);
        else
          ent:=gen_random_uuid();ver:=gen_random_uuid();
          slots:=jsonb_build_object('what',jsonb_build_object('value',item->>'text','source','typed'));
          insert into public.entries(id,person_id,scope_id,side,position) values(ent,r.person_id,r.scope_id,side_name,pos);
          insert into public.entry_versions(id,entry_id,raw_text,accepted_text,slots,template_id,content_hash,ui_metadata)
            values(ver,ent,item->>'text',item->>'text',slots,'legacy',
              encode(extensions.digest(convert_to(jsonb_build_object('accepted_text',item->>'text','slots',slots)::text,'UTF8'),'sha256'),'hex'),item-'text');
          update public.entries set current_version_id=ver where id=ent;
          perform public.enqueue_scoring('relabel_entry',ent,r.scope_id,'migrated capture entry');
        end if;
      end loop;
    end loop;
  end loop;
end $$;

-- Move the originals to a non-exposed schema for rollback and audit.
create schema if not exists capture_archive;
revoke all on schema capture_archive from public,anon,authenticated;
alter table public.dream_profiles set schema capture_archive;
alter table public.dream_preferences set schema capture_archive;
alter table public.dream_memberships set schema capture_archive;
alter table public.dream_events set schema capture_archive;

create function public.capture_profile_json(p_person uuid,p_scope uuid) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('eventId',ev.legacy_id,'mode',coalesce(m.profile_settings->'mode','"typed"'),
    'completedAt',m.onboarding_completed_at,
    'profile',coalesce(m.profile_settings->'profile','{}')||jsonb_build_object(
      'dreams',coalesce((select jsonb_agg(x.item order by x.position) from (
        select e.position,v.ui_metadata||jsonb_build_object('id',coalesce(v.ui_metadata->>'id',e.id::text),'text',v.accepted_text) item
        from public.entries e join public.entry_versions v on v.id=e.current_version_id
        where e.person_id=p_person and e.scope_id=p_scope and e.side='dream' and e.state<>'deleted'
        union all select position,item from public.capture_overflow_entries where person_id=p_person and scope_id=p_scope and side='dream'
      ) x),'[]'::jsonb),
      'gives',coalesce((select jsonb_agg(x.item order by x.position) from (
        select e.position,v.ui_metadata||jsonb_build_object('id',coalesce(v.ui_metadata->>'id',e.id::text),'text',v.accepted_text) item
        from public.entries e join public.entry_versions v on v.id=e.current_version_id
        where e.person_id=p_person and e.scope_id=p_scope and e.side='give' and e.state<>'deleted'
        union all select position,item from public.capture_overflow_entries where person_id=p_person and scope_id=p_scope and side='give'
      ) x),'[]'::jsonb)),
    'dismissed','[]'::jsonb,'dismissedTopics','[]'::jsonb,'accepted','{}'::jsonb)
  from public.scope_memberships m join public.scopes s on s.id=m.scope_id join public.events ev on ev.id=s.event_id
  where m.person_id=p_person and m.scope_id=p_scope and m.onboarding_completed_at is not null
$$;
-- Thin legacy views have explicit auth filters because the projection needs
-- private settings columns that must not be granted on people to organizers.
create view public.dream_profiles as select auth_user_id id,account_settings data,created_at updated_at
  from public.people where auth_user_id=auth.uid();
create view public.dream_preferences as select auth_user_id user_id,preferences data,created_at updated_at
  from public.people where auth_user_id=auth.uid();
create view public.dream_events as select e.legacy_id id,p.auth_user_id owner_id,e.token,e.active,e.presentation data,e.updated_at
  from public.events e join public.people p on p.id=e.owner_id join public.scopes s on s.event_id=e.id
  where p.auth_user_id=auth.uid() or public.belongs_to_scope(s.id);
create view public.dream_memberships as
  select p.auth_user_id user_id,e.legacy_id event_id,public.capture_profile_json(p.id,s.id) data,p.first_name,p.last_name,p.email,m.joined_at updated_at
  from public.scope_memberships m join public.people p on p.id=m.person_id join public.scopes s on s.id=m.scope_id join public.events e on e.id=s.event_id
  where m.onboarding_completed_at is not null and (p.auth_user_id=auth.uid() or public.manages_scope(s.id));
revoke all on public.dream_profiles,public.dream_preferences,public.dream_events,public.dream_memberships from anon,authenticated;
grant select on public.dream_profiles,public.dream_preferences,public.dream_events,public.dream_memberships to authenticated;
create or replace function public.dream_owns_event(event_key text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.events e join public.people p on p.id=e.owner_id where e.legacy_id=event_key and p.auth_user_id=auth.uid())
$$;
create or replace function public.dream_joined_event(event_key text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.events e join public.scopes s on s.event_id=e.id where e.legacy_id=event_key and public.belongs_to_scope(s.id))
$$;
create or replace function public.dream_invite(invite_key text) returns jsonb
language sql stable security definer set search_path='' as $$
  select presentation||jsonb_build_object('active',active) from public.events where token=invite_key or legacy_id=invite_key limit 1
$$;
create or replace function public.dream_save_membership(event_key text,member_data jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin raise exception 'Please reload before saving your profile'; end $$;
-- Retain immutable history on account deletion; detach and anonymize identity.
create or replace function public.dream_delete_account() returns void
language plpgsql security definer set search_path='' as $$
declare person uuid:=public.current_person_id();
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if exists(select 1 from public.events where owner_id=person) then raise exception 'This account owns events. Contact your administrator before deleting it.'; end if;
  update public.scope_memberships set left_at=now() where person_id=person;
  update public.entries set state='deleted' where person_id=person;
  update public.match_scores set status='superseded' where dream_version_id in (select id from public.entry_versions where entry_id in (select id from public.entries where person_id=person))
    or give_version_id in (select id from public.entry_versions where entry_id in (select id from public.entries where person_id=person));
  update public.pair_scores set status='withdrawn' where status<>'accepted' and person in (person_a,person_b);
  update public.people set email=id::text||'@deleted.invalid',auth_user_id=null,first_name='',last_name='',display_name='',phone=null,account_settings='{}',preferences='{}' where id=person;
  delete from auth.users where id=auth.uid();
end $$;

create function public.ensure_person(p_auth uuid,p_email text,p_first text,p_last text) returns uuid
language plpgsql set search_path='' as $$
declare pid uuid;
begin
  select id into pid from public.people where auth_user_id=p_auth;
  if pid is not null then return pid; end if;
  -- Only the server calls this after auth.getUser. Claiming a pre-account
  -- person is based on a verified identity, never a client-supplied person id.
  insert into public.people(auth_user_id,email,display_name,first_name,last_name)
    values(p_auth,lower(p_email),concat_ws(' ',p_first,p_last),p_first,p_last)
    on conflict(email) do update set auth_user_id=excluded.auth_user_id
      where people.auth_user_id is null or people.auth_user_id=excluded.auth_user_id
    returning id into pid;
  if pid is null then raise exception 'Identity already linked'; end if;
  return pid;
end $$;
create function public.capture_snapshot(p_actor uuid) returns jsonb
language sql stable set search_path='' as $$
select jsonb_build_object(
 'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.legacy_id,'owner_id',owner.auth_user_id,'data',e.presentation,'active',e.active,'token',e.token))
   from public.events e join public.people owner on owner.id=e.owner_id join public.scopes s on s.event_id=e.id
   where e.owner_id=p_actor or exists(select 1 from public.scope_memberships m where m.scope_id=s.id and m.person_id=p_actor and m.left_at is null)),'[]'),
 'members',coalesce((select jsonb_agg(jsonb_build_object('user_id',p.auth_user_id,'event_id',e.legacy_id,'data',public.capture_profile_json(p.id,s.id),'first_name',p.first_name,'last_name',p.last_name,'email',p.email))
   from public.scope_memberships m join public.people p on p.id=m.person_id join public.scopes s on s.id=m.scope_id join public.events e on e.id=s.event_id
   where m.onboarding_completed_at is not null and m.left_at is null and (m.person_id=p_actor or exists(select 1 from public.scope_memberships own where own.scope_id=s.id and own.person_id=p_actor and own.role in ('organizer','host') and own.left_at is null))),'[]'),
 'profile',(select account_settings from public.people where id=p_actor),
 'preferences',(select preferences from public.people where id=p_actor))
$$;
create function public.capture_settings(p_actor uuid,p_profile jsonb default null,p_preferences jsonb default null) returns void
language plpgsql set search_path='' as $$
begin
  update public.people set account_settings=coalesce(p_profile,account_settings),preferences=coalesce(p_preferences,preferences),
    first_name=coalesce(p_profile->>'firstName',first_name),last_name=coalesce(p_profile->>'lastName',last_name),
    display_name=case when p_profile is null then display_name else concat_ws(' ',p_profile->>'firstName',p_profile->>'lastName') end where id=p_actor;
end $$;
create function public.capture_save_event(p_actor uuid,p_event jsonb) returns uuid
language plpgsql set search_path='' as $$
declare org uuid;ev uuid;sc uuid;
begin
  if length(btrim(coalesce(p_event->>'name','')))=0 or coalesce(p_event->>'token','')!~'^[a-z0-9][a-z0-9-]{2,79}$' then raise exception 'Invalid event'; end if;
  select id into ev from public.events where legacy_id=p_event->>'id' for update;
  if ev is not null then
    if not exists(select 1 from public.events where id=ev and owner_id=p_actor) then raise exception 'Access denied'; end if;
    update public.events set name=p_event->>'name',token=p_event->>'token',active=(p_event->>'active')::boolean,presentation=p_event,updated_at=now() where id=ev;
    update public.scopes set name=p_event->>'name',active=(p_event->>'active')::boolean,branding=coalesce(p_event->'branding','{}') where event_id=ev;
    return ev;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_actor::text,8));
  select id into org from public.organizations where owner_id=p_actor order by created_at limit 1;
  if org is null then
    insert into public.organizations(owner_id,name) values(p_actor,p_event->>'name') returning id into org;
    insert into public.scopes(kind,organization_id,name) values('organization',org,p_event->>'name') returning id into sc;
    insert into public.scope_memberships(scope_id,person_id,role) values(sc,p_actor,'organizer');
  end if;
  insert into public.events(legacy_id,organization_id,owner_id,token,name,active,presentation)
    values(p_event->>'id',org,p_actor,p_event->>'token',p_event->>'name',coalesce((p_event->>'active')::boolean,true),p_event) returning id into ev;
  insert into public.scopes(kind,organization_id,event_id,name,branding) values('event',org,ev,p_event->>'name',coalesce(p_event->'branding','{}')) returning id into sc;
  insert into public.scope_memberships(scope_id,person_id,role) values(sc,p_actor,'organizer');
  return ev;
end $$;
create function public.capture_join(p_actor uuid,p_event text,p_metadata jsonb) returns uuid
language plpgsql set search_path='' as $$
declare sc uuid;
begin
  select s.id into sc from public.scopes s join public.events e on e.id=s.event_id where e.legacy_id=p_event and
    (e.active or exists(select 1 from public.scope_memberships where scope_id=s.id and person_id=p_actor and left_at is null));
  if sc is null then raise exception 'This event is not accepting new profiles'; end if;
  insert into public.scope_memberships(scope_id,person_id,profile_settings) values(sc,p_actor,p_metadata)
    on conflict(scope_id,person_id) do update set profile_settings=excluded.profile_settings,left_at=null;
  return sc;
end $$;
create function public.record_taxonomy_candidate(p_term text,p_version uuid) returns void
language sql set search_path='' as $$
  insert into public.taxonomy_candidates(term,kind,example_version_ids) values(p_term,'unclassified',array[p_version])
  on conflict(term) do update set occurrences=taxonomy_candidates.occurrences+1,last_seen=now(),
    example_version_ids=(select array_agg(v) from (select distinct unnest(taxonomy_candidates.example_version_ids||excluded.example_version_ids) v limit 10) x)
$$;
do $$
declare f record;
begin
  for f in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
    and p.proname in ('capture_profile_json','ensure_person','capture_snapshot','capture_settings','capture_save_event','capture_join','record_taxonomy_candidate')
  loop execute format('revoke all on function %s from public,anon,authenticated',f.signature);
    execute format('grant execute on function %s to service_role',f.signature); end loop;
end $$;
