-- Local migration only. Keep exhausted provider retries recoverable even when
-- this job has already used the ordinary processing-attempt allowance.
create or replace function public.finish_scoring_job(p_id uuid,p_lease uuid,p_error text,p_failed boolean) returns void
language plpgsql set search_path='' as $$
declare j public.scoring_jobs; retry_delay interval;
begin
  select * into j from public.scoring_jobs where id=p_id and status='running' and lease_token=p_lease for update;
  if not found then return; end if;
  if p_error ~ '^provider_retry(:[0-9]+)?$' then
    retry_delay:=case when p_error='provider_retry' then interval '10 minutes'
      else greatest(interval '10 minutes',(split_part(p_error,':',2)||' seconds')::interval) end;
    -- A newer queued edit supersedes this job, but must also wait ten minutes.
    update public.scoring_jobs set run_after=greatest(run_after,now()+retry_delay)
    where status='queued' and kind=j.kind and
      ((j.entry_id is not null and entry_id=j.entry_id) or
       (j.entry_id is null and entry_id is null and scope_id=j.scope_id));
    if found then
      update public.scoring_jobs set status='done',locked_at=null,lease_token=null,
        error='provider retry superseded by queued job' where id=p_id;
    else
      update public.scoring_jobs set status='queued',attempts=0,run_after=now()+retry_delay,
        locked_at=null,lease_token=null,error='provider_retry' where id=p_id;
    end if;
  elsif p_error is null then
    update public.scoring_jobs set status='done',locked_at=null,lease_token=null,error=null where id=p_id;
  elsif p_failed or exists(select 1 from public.scoring_jobs q where q.status='queued' and q.kind=j.kind and
    ((j.entry_id is not null and q.entry_id=j.entry_id) or (j.entry_id is null and q.entry_id is null and q.scope_id=j.scope_id))) then
    update public.scoring_jobs set status='failed',locked_at=null,lease_token=null,error=p_error where id=p_id;
  else
    update public.scoring_jobs set status='queued',run_after=now()+make_interval(secs=>least(300,30*j.attempts)),
      locked_at=null,lease_token=null,error=p_error where id=p_id;
  end if;
end $$;
