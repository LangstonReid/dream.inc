-- Transactional introduction mail is independent of optional conversation mail.
alter table public.notification_outbox drop constraint notification_outbox_kind_check;
alter table public.notification_outbox add constraint notification_outbox_kind_check
  check(kind in ('introduction','introduced','reminder','message'));
alter table public.notification_outbox add column retry_at timestamptz not null default now();
alter table public.notification_outbox add column first_attempt_at timestamptz;
create unique index notification_transaction_dedupe on public.notification_outbox(match_id,kind,person_id)
  where kind in ('introduction','introduced','reminder');

create table public.message_log (
  id uuid primary key default gen_random_uuid(),
  outbox_id uuid not null unique references public.notification_outbox(id),
  match_id uuid not null references public.matches(id),
  email_type text not null,
  person_id uuid not null references public.people(id),
  provider_id text unique,
  status text not null check(status in ('sending','submitted','delivered','bounced','failed','cancelled')),
  attempts int not null default 0 check(attempts between 0 and 3),
  failure text,
  last_event_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(match_id,email_type,person_id)
);
create table public.notification_webhook_events (
  event_id text primary key,
  provider_id text not null,
  event_type text not null check(event_type in ('email.delivered','email.bounced')),
  occurred_at timestamptz not null,
  received_at timestamptz not null default now()
);
alter table public.message_log enable row level security;
alter table public.notification_webhook_events enable row level security;
revoke all on public.message_log,public.notification_webhook_events from public,anon,authenticated;
grant all on public.message_log,public.notification_webhook_events to service_role;

-- Called each worker tick. Durable uniqueness also handles concurrent discovery.
-- This is the integration boundary for B: intro_text ready, then unlocked_at.
create function public.discover_introduction_notifications() returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  insert into notification_outbox(person_id,match_id,kind,dedupe_key)
    select p.person_id,m.id,k.kind,m.id::text||':'||p.person_id::text||':'||k.kind
    from matches m cross join lateral (values(m.person_a),(m.person_b)) p(person_id)
    cross join lateral (
      select 'introduction'::text kind where m.intro_text is not null and m.unlocked_at is null
      union all select 'introduced' where m.unlocked_at is not null and m.intro_text is not null
      union all select 'reminder' where m.unlocked_at is null and m.intro_text is not null
        and m.accepted_at<=now()-interval '72 hours'
        and case when p.person_id=m.person_a then m.accepted_by_a_at is null else m.accepted_by_b_at is null end
    ) k
    where m.blocked_by is null and m.declined_by_a_at is null and m.declined_by_b_at is null
      and (select count(*) from scope_memberships sm where sm.scope_id=m.scope_id
        and sm.person_id in (m.person_a,m.person_b) and sm.left_at is null)=2
    on conflict do nothing;
end $$;

-- Keep the original insert trigger for opted-in legacy rows; readiness is
-- checked again at delivery. Discovery fills both transactional recipients.
create or replace function public.claim_notifications() returns setof public.notification_outbox
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  -- Resend's idempotency retention is 24h. Never replay ambiguous sends later.
  update notification_outbox set status='failed',failure='Submission outcome unknown; automatic retry stopped'
    where status in ('sending','failed','pending') and first_attempt_at<now()-interval '23 hours';
  return query with pending as (
    select n.id from notification_outbox n join matches m on m.id=n.match_id
    where n.attempts<3 and n.retry_at<=now()
      and (n.first_attempt_at is null or n.first_attempt_at>now()-interval '23 hours')
      and (n.status in ('pending','failed') or (n.status='sending' and n.locked_at<now()-interval '2 minutes'))
      and (n.kind='message' or m.intro_text is not null)
    order by n.created_at,n.id for update of n skip locked limit 5
  ) update notification_outbox n set status='sending',locked_at=clock_timestamp(),attempts=attempts+1,
      first_attempt_at=coalesce(n.first_attempt_at,now())
    from pending where n.id=pending.id returning n.*;
end $$;

-- Lease fencing and the log are committed before contacting the provider.
create function public.begin_notification(p_id uuid,p_locked_at timestamptz) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare n notification_outbox;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  select * into n from notification_outbox where id=p_id and status='sending'
    and locked_at=p_locked_at and attempts<=3 for update;
  if n.id is null then return false; end if;
  insert into message_log(outbox_id,match_id,email_type,person_id,status,attempts)
    values(n.id,n.match_id,case when n.kind='message' then 'message:'||n.message_id::text else n.kind end,n.person_id,'sending',n.attempts)
    on conflict(outbox_id) do update set attempts=excluded.attempts,updated_at=now()
      where message_log.provider_id is null and message_log.status in ('sending','failed');
  return found;
end $$;

create function public.finish_notification(p_id uuid,p_locked_at timestamptz,p_status text,p_failure text,p_provider_id text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare n notification_outbox;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  if p_status not in ('submitted','failed','cancelled') then raise exception 'Invalid notification status'; end if;
  if p_status='submitted' and nullif(p_provider_id,'') is null then raise exception 'Missing provider id'; end if;
  if p_provider_id is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_provider_id,21));
  end if;
  update notification_outbox set status=p_status,failure=p_failure,provider_id=coalesce(p_provider_id,provider_id),
    retry_at=now()+interval '1 minute'*power(2,attempts)
    where id=p_id and status='sending' and locked_at=p_locked_at returning * into n;
  if n.id is null then return; end if;
  update message_log set status=p_status,failure=p_failure,provider_id=coalesce(p_provider_id,provider_id),updated_at=now()
    where outbox_id=n.id and status not in ('delivered','bounced');
  -- A verified webhook can race the provider response. Retain and reconcile it.
  update message_log l set status=case e.event_type when 'email.bounced' then 'bounced' else 'delivered' end,
    last_event_at=e.occurred_at,updated_at=now()
    from (select * from notification_webhook_events where provider_id=p_provider_id
      order by (event_type='email.bounced') desc,occurred_at desc limit 1) e
    where l.outbox_id=n.id and l.status<>'bounced';
end $$;

create function public.record_notification_event(p_event_id text,p_provider_id text,p_type text,p_at timestamptz)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_provider_id,21));
  insert into notification_webhook_events(event_id,provider_id,event_type,occurred_at)
    values(p_event_id,p_provider_id,p_type,p_at) on conflict do nothing;
  if not found then return; end if;
  -- Bounce is terminal, even when delivery and bounce arrive out of order.
  update message_log set status=case p_type when 'email.bounced' then 'bounced' else 'delivered' end,
    last_event_at=greatest(last_event_at,p_at),updated_at=now()
    where provider_id=p_provider_id and status<>'bounced';
end $$;

revoke all on function public.discover_introduction_notifications(),public.begin_notification(uuid,timestamptz),
  public.finish_notification(uuid,timestamptz,text,text,text),public.record_notification_event(text,text,text,timestamptz)
  from public,anon,authenticated;
grant execute on function public.discover_introduction_notifications(),public.begin_notification(uuid,timestamptz),
  public.finish_notification(uuid,timestamptz,text,text,text),public.record_notification_event(text,text,text,timestamptz)
  to service_role;
notify pgrst,'reload schema';
