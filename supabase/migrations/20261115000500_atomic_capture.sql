alter table public.entries add column client_key text;
alter table public.entries add column ui_fields jsonb not null default '{}';
create function public.capture_entry_items(p_person uuid,p_scope uuid,p_side text) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(x.item order by x.position),'[]'::jsonb) from (
    select e.position,v.ui_metadata||e.ui_fields||jsonb_build_object(
      'id',coalesce(e.client_key,v.ui_metadata->>'id',e.id::text),'text',v.accepted_text) item
    from public.entries e join public.entry_versions v on v.id=e.current_version_id
    where e.person_id=p_person and e.scope_id=p_scope and e.side=p_side and e.state<>'deleted'
    union all select position,item from public.capture_overflow_entries
      where person_id=p_person and scope_id=p_scope and side=p_side
  ) x
$$;
create or replace function public.capture_profile_json(p_person uuid,p_scope uuid) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('eventId',ev.legacy_id,'mode',coalesce(m.profile_settings->'mode','"typed"'),
    'completedAt',m.onboarding_completed_at,
    'profile',coalesce(m.profile_settings->'profile','{}')||jsonb_build_object(
      'dreams',public.capture_entry_items(p_person,p_scope,'dream'),
      'gives',public.capture_entry_items(p_person,p_scope,'give')),
    'dismissed','[]'::jsonb,'dismissedTopics','[]'::jsonb,'accepted','{}'::jsonb)
  from public.scope_memberships m join public.scopes s on s.id=m.scope_id join public.events ev on ev.id=s.event_id
  where m.person_id=p_person and m.scope_id=p_scope and m.onboarding_completed_at is not null
$$;
create function public.capture_commit_membership(p_actor uuid,p_event text,p_metadata jsonb,p_prepared jsonb,p_overflow jsonb)
returns uuid language plpgsql set search_path='' as $$
declare sc uuid;item jsonb;v uuid;e record;was_complete boolean;
begin
  sc:=public.capture_join(p_actor,p_event,p_metadata);
  perform pg_advisory_xact_lock(hashtextextended(sc::text,42));
  select onboarding_completed_at is not null into was_complete from public.scope_memberships
    where scope_id=sc and person_id=p_actor;
  for item in select * from jsonb_array_elements(p_prepared) loop
    v:=public.save_entry(p_actor,sc,item->>'side',(item->>'position')::smallint,item->'slots',item->>'template',
      item->>'raw',item->>'text',item->'labels',item->>'full',item->>'counterpart',item->>'space');
    update public.entries set client_key=item#>>'{ui,id}',ui_fields=(item->'ui')-'text'
      where current_version_id=v and person_id=p_actor and scope_id=sc;
  end loop;
  for e in select * from public.entries where scope_id=sc and person_id=p_actor and state<>'deleted' loop
    if not exists(select 1 from jsonb_array_elements(p_prepared) i where i->>'side'=e.side and (i->>'position')::int=e.position)
      then perform public.delete_entry(p_actor,e.id); end if;
  end loop;
  delete from public.capture_overflow_entries where person_id=p_actor and scope_id=sc;
  insert into public.capture_overflow_entries(scope_id,person_id,side,position,item)
    select sc,p_actor,i->>'side',(i->>'position')::int,i->'item' from jsonb_array_elements(p_overflow) i;
  if not was_complete then perform public.complete_onboarding(p_actor,sc); end if;
  return sc;
end $$;
revoke all on function public.capture_entry_items(uuid,uuid,text),public.capture_commit_membership(uuid,text,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.capture_entry_items(uuid,uuid,text),public.capture_commit_membership(uuid,text,jsonb,jsonb,jsonb) to service_role;
