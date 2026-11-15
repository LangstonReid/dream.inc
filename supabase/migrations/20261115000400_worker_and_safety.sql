-- Save/accept/recompute all acquire the same scope lock. The entry transaction
-- then takes its slot lock in a consistent order.
create function public.lock_entry_scope() returns trigger
language plpgsql set search_path='' as $$
begin perform pg_advisory_xact_lock(hashtextextended(new.scope_id::text,42)); return new; end $$;
create trigger entries_scope_lock before insert or update on public.entries for each row execute function public.lock_entry_scope();

create or replace function public.claim_scoring_job() returns setof public.scoring_jobs
language plpgsql set search_path='' as $$
declare expired public.scoring_jobs;
begin
  for expired in select * from public.scoring_jobs where status='running' and locked_at<now()-interval '5 minutes' for update skip locked
  loop
    -- A later edit may already have queued this entry. Mark the obsolete
    -- attempt failed instead of violating the partial unique index.
    if expired.attempts>=3 or exists(select 1 from public.scoring_jobs q where q.status='queued' and q.kind=expired.kind and
      ((expired.entry_id is not null and q.entry_id=expired.entry_id) or (expired.entry_id is null and q.entry_id is null and q.scope_id=expired.scope_id))) then
      update public.scoring_jobs set status='failed',locked_at=null,lease_token=null,error='worker lease expired' where id=expired.id;
    else
      update public.scoring_jobs set status='queued',locked_at=null,lease_token=null,error='worker lease expired',run_after=now() where id=expired.id;
    end if;
  end loop;
  return query update public.scoring_jobs set status='running',locked_at=now(),attempts=attempts+1,lease_token=gen_random_uuid()
    where id=(select id from public.scoring_jobs where status='queued' and run_after<=now() and attempts<3 order by run_after,id for update skip locked limit 1)
    returning *;
end $$;
create function public.finish_scoring_job(p_id uuid,p_lease uuid,p_error text,p_failed boolean) returns void
language plpgsql set search_path='' as $$
declare j public.scoring_jobs;
begin
  select * into j from public.scoring_jobs where id=p_id and status='running' and lease_token=p_lease for update;
  if not found then return; end if;
  if p_error is null then update public.scoring_jobs set status='done',locked_at=null,lease_token=null,error=null where id=p_id;
  elsif p_failed or exists(select 1 from public.scoring_jobs q where q.status='queued' and q.kind=j.kind and
    ((j.entry_id is not null and q.entry_id=j.entry_id) or (j.entry_id is null and q.entry_id is null and q.scope_id=j.scope_id))) then
    update public.scoring_jobs set status='failed',locked_at=null,lease_token=null,error=p_error where id=p_id;
  else
    update public.scoring_jobs set status='queued',run_after=now()+make_interval(secs=>least(300,30*j.attempts)),
      locked_at=null,lease_token=null,error=p_error where id=p_id;
  end if;
end $$;
create function public.matching_admin_metrics() returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'queue_depth',(select count(*) from public.scoring_jobs where status='queued'),
    'failed_jobs',coalesce((select jsonb_agg(jsonb_build_object('id',id,'attempts',attempts,'error',error)) from (select * from public.scoring_jobs where status='failed' order by created_at desc limit 100) x),'[]'),
    'monthly_spend',coalesce((select jsonb_agg(x) from (select organization_id,sum(cents) cents from public.ai_spend_ledger where created_at>=date_trunc('month',now()) group by organization_id) x),'[]'))
$$;
create function public.update_version_ui(p_version uuid,p_metadata jsonb) returns void
language plpgsql set search_path='' as $$
begin
  -- UI metadata is carried on the next version, never modified in history.
  -- Kept as a no-op guard so callers cannot mutate an approved version.
  raise exception 'Version metadata is immutable';
end $$;
revoke all on function public.lock_entry_scope(),public.finish_scoring_job(uuid,uuid,text,boolean),public.matching_admin_metrics(),public.update_version_ui(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.finish_scoring_job(uuid,uuid,text,boolean),public.matching_admin_metrics() to service_role;

-- Accepted text may have a cosmetic edit while scoring was running. Do not
-- publish cached scores against a version that is no longer current.
create function public.guard_current_score() returns trigger language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from public.entries where current_version_id=new.dream_version_id and state='active')
    or not exists(select 1 from public.entries where current_version_id=new.give_version_id and state='active') then
    new.status:='superseded';
  end if;
  return new;
end $$;
create trigger guard_scores before insert or update on public.match_scores for each row execute function public.guard_current_score();
revoke all on function public.guard_current_score() from public,anon,authenticated;
