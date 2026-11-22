-- Logo references only come from the verified server upload path.
alter table public.events add column logo_object_path text
  check (logo_object_path is null or logo_object_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.png$');

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('event-logos','event-logos',true,2097152,array['image/png'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

-- Public object downloads use the bucket's public setting, not table listing.
-- Restrictive policies block direct writes even if another policy grants them.
create policy event_logos_no_direct_insert on storage.objects as restrictive for insert
  to anon,authenticated with check(bucket_id<>'event-logos');
create policy event_logos_no_direct_update on storage.objects as restrictive for update
  to anon,authenticated using(bucket_id<>'event-logos') with check(bucket_id<>'event-logos');
create policy event_logos_no_direct_delete on storage.objects as restrictive for delete
  to anon,authenticated using(bucket_id<>'event-logos');

create function dream_private.event_logo_projection() returns trigger
language plpgsql set search_path='' as $$
begin
  new.presentation:=(coalesce(new.presentation,'{}')-'eventLogoPath'-'logoImage'-'iconImage')
    || case when new.logo_object_path is null then '{}'::jsonb
            else jsonb_build_object('eventLogoPath',new.logo_object_path) end;
  return new;
end $$;
create trigger event_logo_projection before insert or update of presentation,logo_object_path on public.events
for each row execute function dream_private.event_logo_projection();

create function public.event_branding_target(p_actor uuid,p_key text) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('eventId',e.id,'organizationId',e.organization_id,'logoPath',e.logo_object_path)
  from public.events e join public.organizations o on o.id=e.organization_id
  where e.legacy_id=p_key and e.archived_at is null and
    (p_actor in (e.owner_id,o.owner_id) or exists(
      select 1 from public.scopes s join public.scope_memberships m on m.scope_id=s.id
      where m.person_id=p_actor and m.left_at is null and m.role in ('organizer','host')
        and (s.event_id=e.id or (s.kind='organization' and s.organization_id=e.organization_id))
    ))
$$;

create function public.save_event_branding(p_actor uuid,p_key text,p_details jsonb,
  p_change_logo boolean,p_logo text,p_expected text) returns jsonb
language plpgsql set search_path='' as $$
declare target jsonb; ev public.events%rowtype; fields jsonb; dt date; old_logo text; next_name text;
begin
  target:=public.event_branding_target(p_actor,p_key);
  if target is null then return null; end if;
  select * into ev from public.events where id=(target->>'eventId')::uuid for update;
  target:=public.event_branding_target(p_actor,p_key);
  if target is null then return null; end if;
  old_logo:=ev.logo_object_path;
  if p_change_logo and old_logo is distinct from p_expected then
    raise exception 'The event logo changed. Reload and try again.' using errcode='40001';
  end if;
  if p_change_logo and p_logo is not null and
    (p_logo !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.png$'
     or split_part(p_logo,'/',1)<>ev.organization_id::text or split_part(p_logo,'/',2)<>ev.id::text) then
    raise exception 'Invalid event logo';
  end if;
  fields:=coalesce(ev.presentation,'{}');
  next_name:=ev.name;
  if p_details is not null then
    dt:=nullif(p_details->>'eventDate','')::date;
    next_name:=p_details->>'name';
    if next_name is distinct from ev.name then
      fields:=fields||jsonb_build_object('logoText',
        coalesce(nullif((select string_agg(upper(left(w,1)),'' order by n)
          from regexp_split_to_table(next_name,'\s+') with ordinality as word(w,n) where n<=2),''),'D'));
    end if;
    fields:=fields||(p_details-'eventDate'-'dateOverride')||jsonb_build_object(
      'eventDate',dt,'dateOverride',nullif(p_details->>'dateOverride',''),
      'branding',coalesce(fields->'branding','{}')||jsonb_build_object(
        'eventDisplayName',next_name,'organizerDisplayName',p_details->>'host'));
    update public.scopes set name=next_name,branding=coalesce(branding,'{}')||jsonb_build_object(
      'eventDisplayName',next_name,'organizerDisplayName',p_details->>'host') where event_id=ev.id;
  end if;
  update public.events set name=next_name,presentation=fields,updated_at=now(),
    logo_object_path=case when p_change_logo then p_logo else old_logo end
  where id=ev.id returning * into ev;
  return jsonb_build_object('oldLogoPath',old_logo,'event',ev.presentation||
    jsonb_build_object('id',ev.legacy_id,'token',ev.token,'name',ev.name,'active',ev.active,
      'createdAt',ev.created_at,'registrationClosed',ev.registration_closed));
end $$;
revoke all on function public.event_branding_target(uuid,text),
  public.save_event_branding(uuid,text,jsonb,boolean,text,text) from public,anon,authenticated;
grant execute on function public.event_branding_target(uuid,text),
  public.save_event_branding(uuid,text,jsonb,boolean,text,text) to service_role;

-- Expose managed event identity without widening access to attendee profiles
-- or granting co-organizers the legacy owner-only event mutation.
create or replace function public.capture_snapshot(p_actor uuid) returns jsonb
language sql stable set search_path='' as $$
select jsonb_build_object(
 'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.legacy_id,'owner_id',owner.auth_user_id,
    'can_manage',managed.target is not null,
    'data',e.presentation||jsonb_build_object('name',e.name,'createdAt',e.created_at,'registrationClosed',e.registration_closed),
    'active',e.active,'token',e.token))
   from public.events e join public.people owner on owner.id=e.owner_id join public.scopes s on s.event_id=e.id
   cross join lateral (select public.event_branding_target(p_actor,e.legacy_id) target) managed
   where e.archived_at is null and (managed.target is not null or exists(select 1 from public.scope_memberships m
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
