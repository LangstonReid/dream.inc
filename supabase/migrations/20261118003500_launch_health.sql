-- Exact transition times for new status changes; legacy failures have no
-- reconstructable failure timestamp and are not falsely dated to this rollout.
alter table public.scoring_jobs add column status_changed_at timestamptz;
create function dream_private.track_scoring_status() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
  if tg_op='INSERT' or new.status is distinct from old.status then
    new.status_changed_at:=now();
  end if;
  return new;
end $$;
create trigger scoring_status_transition before insert or update on public.scoring_jobs
for each row execute function dream_private.track_scoring_status();
revoke all on function dream_private.track_scoring_status() from public,anon,authenticated;

create function public.launch_readiness_health(p_now timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare stuck int; recent_failed int; webhook_stale boolean; budget_low int;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  select count(*) into stuck from scoring_jobs where status='running'
    and coalesce(status_changed_at,locked_at,created_at)<p_now-interval '10 minutes';
  select count(*) into recent_failed from scoring_jobs where status='failed'
    and status_changed_at>=p_now-interval '1 hour';
  select exists(select 1 from message_log where provider_id is not null and created_at>=p_now-interval '24 hours')
    and not exists(select 1 from notification_webhook_events where received_at>=p_now-interval '24 hours')
    into webhook_stale;
  select count(*) into budget_low from organizations o where
    (select coalesce(sum(l.cents),0) from ai_spend_ledger l
     left join ai_spend_resolutions r on r.reservation_id=l.id
     where l.organization_id=o.id and (not l.reservation or r.reservation_id is null))
      >=o.ai_budget_cents*0.9 and o.ai_budget_cents>0;
  return jsonb_build_object('healthy',stuck=0 and recent_failed<=3 and not webhook_stale and budget_low=0,
    'stuckJobs',stuck,'recentFailedJobs',recent_failed,'webhookStale',webhook_stale,'lowBudgetOrganizations',budget_low);
end $$;
revoke all on function public.launch_readiness_health(timestamptz) from public,anon,authenticated;
grant execute on function public.launch_readiness_health(timestamptz) to service_role;
notify pgrst,'reload schema';
