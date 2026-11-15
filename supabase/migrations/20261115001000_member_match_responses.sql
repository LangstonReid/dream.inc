-- Organizer acceptance creates the introduction; each member's response is
-- independent. Contact access is unlocked only after both accept.
alter table public.matches add column declined_by_a_at timestamptz;
alter table public.matches add column declined_by_b_at timestamptz;

create function public.respond_to_match(p_actor uuid,p_match uuid,p_accept boolean)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare m matches;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  select * into m from matches where id=p_match for update;
  if m.id is null or p_actor is null or p_actor not in (m.person_a,m.person_b) then raise exception 'Access denied'; end if;
  if not exists(select 1 from scope_memberships where person_id=p_actor and scope_id=m.scope_id and left_at is null) then
    raise exception 'Access denied';
  end if;
  if p_actor=m.person_a then
    update matches set unlocked_at=null,accepted_by_a_at=case when p_accept then coalesce(accepted_by_a_at,now()) else null end,
      declined_by_a_at=case when p_accept then null else now() end where id=p_match;
  else
    update matches set unlocked_at=null,accepted_by_b_at=case when p_accept then coalesce(accepted_by_b_at,now()) else null end,
      declined_by_b_at=case when p_accept then null else now() end where id=p_match;
  end if;
  update matches set unlocked_at=case when accepted_by_a_at is not null and accepted_by_b_at is not null
    then coalesce(unlocked_at,now()) else null end where id=p_match;
end $$;
revoke all on function public.respond_to_match(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.respond_to_match(uuid,uuid,boolean) to service_role;

create function public.room_preview(p_event text) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare sc uuid;
begin
  select s.id into sc from events ev join scopes s on s.event_id=ev.id
    where ev.legacy_id=p_event and ev.active and s.active;
  if sc is null then raise exception 'Community not found'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('summary',
    format('Offers %s related to %s.',replace(x.modality,'_',' '),replace(x.category,'_',' ')),'prescore',0)),'[]'::jsonb)
    from (select distinct l.category,l.modality from entries e
      join entry_labels l on l.entry_version_id=e.current_version_id
      join scope_memberships m on m.scope_id=e.scope_id and m.person_id=e.person_id
      where e.scope_id=sc and e.side='give' and e.state='active'
        and m.left_at is null and m.onboarding_completed_at is not null
        and l.category in ('investors','customers','cofounder','hiring','job','mentor','feedback','learning','intro','advice','help','partners','collab','space_tools','stage','life','impact')
        and l.modality in ('money','intro','conversation','ongoing','work','access','commitment')
      order by l.category,l.modality limit 20) x);
end $$;
revoke all on function public.room_preview(text) from public,anon,authenticated;
grant execute on function public.room_preview(text) to service_role;
notify pgrst,'reload schema';
