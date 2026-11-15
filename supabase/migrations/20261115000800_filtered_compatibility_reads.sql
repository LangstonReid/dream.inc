-- Views run with owner table permissions, but callable functions still need
-- explicit execution permission. Grant only an authorization-checked wrapper,
-- never the unfiltered internal JSON projection.
create function public.read_capture_profile(p_person uuid,p_scope uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if p_person is distinct from public.current_person_id() and not public.manages_scope(p_scope) then
    raise exception 'Access denied'; end if;
  return public.capture_profile_json(p_person,p_scope);
end $$;
revoke all on function public.read_capture_profile(uuid,uuid) from public,anon;
grant execute on function public.read_capture_profile(uuid,uuid) to authenticated,service_role;
create or replace view public.dream_memberships as
  select p.auth_user_id user_id,e.legacy_id event_id,public.read_capture_profile(p.id,s.id) data,
    p.first_name,p.last_name,p.email,m.joined_at updated_at
  from public.scope_memberships m join public.people p on p.id=m.person_id
  join public.scopes s on s.id=m.scope_id join public.events e on e.id=s.event_id
  where m.onboarding_completed_at is not null and m.left_at is null
    and (p.auth_user_id=auth.uid() or public.manages_scope(s.id));
