-- A provider mismatch blocks normal claims (and their lease cleanup). Let the
-- owning switch recover expired jobs, never jobs with a live five-minute lease.
create function public.recover_switch_jobs(p_lease uuid) returns int
language plpgsql security definer set search_path=public,pg_temp as $$
declare recovered int;
begin
 if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
 perform 1 from matching_provider_state where singleton and switching and lease=p_lease for update;
 if not found then raise exception 'Provider-switch lease expired'; end if;
 update scoring_jobs set status=case when attempts>=3 then 'failed' else 'queued' end,
  locked_at=null,lease_token=null,error='worker lease expired'
  where status='running' and locked_at<now()-interval '5 minutes';
 get diagnostics recovered=row_count;
 return recovered;
end $$;
revoke all on function public.recover_switch_jobs(uuid) from public,anon,authenticated;
grant execute on function public.recover_switch_jobs(uuid) to service_role;
notify pgrst,'reload schema';
