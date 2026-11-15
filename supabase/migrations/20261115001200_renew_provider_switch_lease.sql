-- The operator renews its lease before paid preparation, including after
-- waiting for existing jobs. Re-entering with the same lease is not a takeover.
create or replace function public.begin_provider_switch(p_lease uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare state matching_provider_state;
begin
  if p_lease is null then raise exception 'Missing provider-switch lease'; end if;
  select * into state from matching_provider_state where singleton for update;
  if state.switching and state.heartbeat>now()-interval '5 minutes' and state.lease is distinct from p_lease then
    raise exception 'Another provider switch is running';
  end if;
  update matching_provider_state set switching=true,lease=p_lease,heartbeat=now() where singleton;
end $$;
revoke all on function public.begin_provider_switch(uuid) from public,anon,authenticated;
grant execute on function public.begin_provider_switch(uuid) to service_role;
notify pgrst,'reload schema';
