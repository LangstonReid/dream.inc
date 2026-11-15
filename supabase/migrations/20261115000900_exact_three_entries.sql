-- Exactly three visible Dreams and Gives. Existing extra text is historical,
-- never silently discarded and never eligible for matching.
-- Operator must export hosted overflow before applying if it is nonempty.
do $$
declare r record; archive_scope uuid; batch_no int; ent uuid; ver uuid; sl jsonb;
begin
  for r in select o.*,s.organization_id,s.name scope_name from public.capture_overflow_entries o
    join public.scopes s on s.id=o.scope_id order by o.scope_id,o.person_id,o.side,o.position
  loop
    batch_no:=(r.position-4)/3;
    select id into archive_scope from public.scopes where
      labels->>'deleted_archive_of'=r.scope_id::text and labels->>'archive_batch'=batch_no::text;
    if archive_scope is null then
      insert into public.scopes(kind,organization_id,name,active,labels)
        values('organization',r.organization_id,r.scope_name||' · deleted entry history',false,
          jsonb_build_object('deleted_archive_of',r.scope_id,'archive_batch',batch_no))
        returning id into archive_scope;
    end if;
    ent:=gen_random_uuid();ver:=gen_random_uuid();
    sl:=jsonb_build_object('what',jsonb_build_object('value',r.item->>'text','source','typed'));
    insert into public.entries(id,person_id,scope_id,side,position,state,client_key,ui_fields)
      values(ent,r.person_id,archive_scope,r.side,((r.position-4)%3)+1,'deleted',r.item->>'id',
        (r.item-'text')||jsonb_build_object('original_scope_id',r.scope_id,'original_position',r.position));
    insert into public.entry_versions(id,entry_id,raw_text,accepted_text,slots,template_id,content_hash,ui_metadata)
      values(ver,ent,r.item->>'text',r.item->>'text',sl,'legacy-archived',
        encode(extensions.digest(convert_to(jsonb_build_object('accepted_text',r.item->>'text','slots',sl)::text,'UTF8'),'sha256'),'hex'),
        (r.item-'text')||jsonb_build_object('original_scope_id',r.scope_id,'original_position',r.position));
    update public.entries set current_version_id=ver where id=ent;
  end loop;
end $$;

create or replace function public.capture_entry_items(p_person uuid,p_scope uuid,p_side text) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(v.ui_metadata||e.ui_fields||jsonb_build_object(
    'id',coalesce(e.client_key,v.ui_metadata->>'id',e.id::text),'text',v.accepted_text)
    order by e.position),'[]'::jsonb)
  from public.entries e join public.entry_versions v on v.id=e.current_version_id
  where e.person_id=p_person and e.scope_id=p_scope and e.side=p_side and e.state<>'deleted'
$$;

drop function public.capture_commit_membership(uuid,text,jsonb,jsonb,jsonb);
create function public.capture_commit_membership(p_actor uuid,p_event text,p_metadata jsonb,p_prepared jsonb)
returns uuid language plpgsql set search_path='' as $$
declare sc uuid;item jsonb;v uuid;was_complete boolean;
begin
  if jsonb_typeof(p_prepared) is distinct from 'array'
    or (select count(*) from jsonb_array_elements(p_prepared) i where i->>'side'='dream')<>3 then
    raise exception 'Pick your 3 Dreams'; end if;
  if (select count(*) from jsonb_array_elements(p_prepared) i where i->>'side'='give')<>3 then
    raise exception 'Pick your 3 Gives'; end if;
  if jsonb_array_length(p_prepared)<>6 or
    (select count(distinct (i->>'side',i->>'position')) from jsonb_array_elements(p_prepared) i)<>6 or
    exists(select 1 from jsonb_array_elements(p_prepared) i where (i->>'position')::int not between 1 and 3) then
    raise exception 'Invalid entry positions'; end if;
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
  if not was_complete then perform public.complete_onboarding(p_actor,sc); end if;
  return sc;
end $$;
revoke all on function public.capture_commit_membership(uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.capture_commit_membership(uuid,text,jsonb,jsonb) to service_role;

-- The public compatibility RPC cannot bypass server labeling or count checks.
create or replace function public.dream_save_membership(event_key text,member_data jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
  if jsonb_typeof(member_data#>'{profile,dreams}') is distinct from 'array'
    or jsonb_array_length(member_data#>'{profile,dreams}')<>3 then raise exception 'Pick your 3 Dreams'; end if;
  if jsonb_typeof(member_data#>'{profile,gives}') is distinct from 'array'
    or jsonb_array_length(member_data#>'{profile,gives}')<>3 then raise exception 'Pick your 3 Gives'; end if;
  raise exception 'Please reload before saving your profile';
end $$;

create or replace function public.complete_onboarding(p_person uuid,p_scope uuid) returns void
language plpgsql set search_path='' as $$
declare e record;
begin
  if (select count(*) from public.entries where person_id=p_person and scope_id=p_scope and side='dream' and state<>'deleted')<>3
    then raise exception 'Pick your 3 Dreams'; end if;
  if (select count(*) from public.entries where person_id=p_person and scope_id=p_scope and side='give' and state<>'deleted')<>3
    then raise exception 'Pick your 3 Gives'; end if;
  update public.scope_memberships set onboarding_completed_at=coalesce(onboarding_completed_at,now())
    where person_id=p_person and scope_id=p_scope and left_at is null;
  if not found then raise exception 'Not a member of this scope'; end if;
  for e in select id from public.entries where person_id=p_person and scope_id=p_scope and state='active'
  loop perform public.enqueue_scoring('score_entry',e.id,p_scope,'onboarding completed'); end loop;
end $$;

-- All references were replaced above. No overflow storage remains.
drop table public.capture_overflow_entries;
notify pgrst,'reload schema';
