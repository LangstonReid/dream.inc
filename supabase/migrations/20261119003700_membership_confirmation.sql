-- A separate queue cannot be consumed incorrectly by an older match-mail worker.
create table public.membership_confirmation_outbox (
  id uuid primary key default gen_random_uuid(),
  scope_id uuid not null references public.scopes(id),
  person_id uuid not null references public.people(id),
  status text not null default 'pending'
    check(status in ('pending','sending','submitted','failed','cancelled')),
  attempts int not null default 0 check(attempts between 0 and 3),
  locked_at timestamptz, first_attempt_at timestamptz,
  retry_at timestamptz not null default now(), provider_id text,
  mail jsonb, created_at timestamptz not null default now(),
  unique(scope_id,person_id)
);
alter table public.membership_confirmation_outbox enable row level security;
revoke all on public.membership_confirmation_outbox from public,anon,authenticated;
grant all on public.membership_confirmation_outbox to service_role;
alter table public.message_log add column membership_confirmation_id uuid unique
  references public.membership_confirmation_outbox(id);
alter table public.message_log drop constraint message_log_notification_identity;
alter table public.message_log add constraint message_log_notification_identity check(
  (outbox_id is not null and match_id is not null and digest_outbox_id is null and membership_confirmation_id is null) or
  (outbox_id is null and match_id is null and digest_outbox_id is not null and event_id is not null and membership_confirmation_id is null) or
  (outbox_id is null and match_id is null and digest_outbox_id is null and event_id is not null and membership_confirmation_id is not null)
);

create function public.enqueue_membership_confirmation(p_person uuid,p_scope uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare result uuid;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  if not exists(
    select 1 from scope_memberships m join people p on p.id=m.person_id
    join scopes s on s.id=m.scope_id join events e on e.id=s.event_id
    where m.person_id=p_person and m.scope_id=p_scope and m.left_at is null
      and m.onboarding_completed_at is not null and p.auth_user_id is not null
      and s.labels->>'fixture' is null
  ) then raise exception 'Completed real membership required'; end if;
  insert into membership_confirmation_outbox(scope_id,person_id)
    values(p_scope,p_person) on conflict(scope_id,person_id) do nothing;
  select id into result from membership_confirmation_outbox where scope_id=p_scope and person_id=p_person;
  return result;
end $$;

create function dream_private.queue_membership_confirmation() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if new.onboarding_completed_at is null then return new; end if;
  if tg_op='UPDATE' and old.onboarding_completed_at is not null then return new; end if;
  if exists(select 1 from people p join scopes s on s.id=new.scope_id
    where p.id=new.person_id and p.auth_user_id is not null and s.event_id is not null
      and s.labels->>'fixture' is null) then
    perform enqueue_membership_confirmation(new.person_id,new.scope_id);
  end if;
  return new;
end $$;
create trigger queue_membership_confirmation after insert or update of onboarding_completed_at
  on public.scope_memberships for each row execute function dream_private.queue_membership_confirmation();

create function public.claim_membership_confirmations(p_id uuid default null)
returns setof public.membership_confirmation_outbox
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  return query with ready as (
    select n.id from membership_confirmation_outbox n
    where (p_id is null or n.id=p_id) and n.attempts<3 and n.retry_at<=now()
      and (n.first_attempt_at is null or n.first_attempt_at>now()-interval '23 hours')
      and (n.status in ('pending','failed') or (n.status='sending' and n.locked_at<now()-interval '2 minutes'))
    order by n.created_at,n.id for update skip locked limit 5
  ) update membership_confirmation_outbox n
    set status='sending',attempts=attempts+1,locked_at=clock_timestamp(),
      first_attempt_at=coalesce(first_attempt_at,now())
    from ready where n.id=ready.id returning n.*;
end $$;

create function public.begin_membership_confirmation(p_id uuid,p_locked_at timestamptz,p_mail jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare n membership_confirmation_outbox; ev uuid;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  select * into n from membership_confirmation_outbox where id=p_id
    and status='sending' and locked_at=p_locked_at for update;
  if n.id is null then return null; end if;
  select s.event_id into ev from scope_memberships m join scopes s on s.id=m.scope_id
    join people p on p.id=m.person_id
    where m.scope_id=n.scope_id and m.person_id=n.person_id and m.left_at is null
      and m.onboarding_completed_at is not null and p.auth_user_id is not null;
  if ev is null then
    update membership_confirmation_outbox set status='cancelled',mail=null where id=n.id;
    return null;
  end if;
  insert into message_log(membership_confirmation_id,event_id,email_type,person_id,status,attempts)
    values(n.id,ev,'membership_confirmation',n.person_id,'sending',n.attempts)
    on conflict(membership_confirmation_id) do update set attempts=excluded.attempts,updated_at=now()
      where message_log.provider_id is null and message_log.status in ('sending','failed');
  if not found then return null; end if;
  update membership_confirmation_outbox set mail=coalesce(mail,p_mail) where id=n.id returning mail into p_mail;
  return p_mail;
end $$;

create function public.finish_membership_confirmation(p_id uuid,p_locked_at timestamptz,p_status text,p_provider_id text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare n membership_confirmation_outbox;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  if p_status not in ('submitted','failed','cancelled') then raise exception 'Invalid notification status'; end if;
  if p_status='submitted' and nullif(p_provider_id,'') is null then raise exception 'Missing provider id'; end if;
  if p_provider_id is not null then perform pg_advisory_xact_lock(hashtextextended(p_provider_id,21)); end if;
  update membership_confirmation_outbox set status=p_status,provider_id=coalesce(p_provider_id,provider_id),
    retry_at=now()+interval '1 minute'*power(2,attempts)
    where id=p_id and status='sending' and locked_at=p_locked_at returning * into n;
  if n.id is null then return; end if;
  update message_log set status=p_status,provider_id=coalesce(p_provider_id,provider_id),updated_at=now()
    where membership_confirmation_id=n.id and status not in ('delivered','bounced');
  update message_log l set status=case e.event_type when 'email.bounced' then 'bounced' else 'delivered' end,
    last_event_at=e.occurred_at,updated_at=now()
    from (select * from notification_webhook_events where provider_id=p_provider_id
      order by (event_type='email.bounced') desc,occurred_at desc limit 1) e
    where l.membership_confirmation_id=n.id and l.status<>'bounced';
end $$;

-- Retained queues must not retain a deleted account's recipient or mail body.
create function dream_private.redact_membership_confirmation() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if new.auth_user_id is null and old.auth_user_id is not null then
    update membership_confirmation_outbox set mail=null,
      status=case when status in ('pending','sending','failed') then 'cancelled' else status end
      where person_id=new.id;
    update message_log set status='cancelled',updated_at=now()
      where person_id=new.id and membership_confirmation_id is not null and provider_id is null;
  end if;
  return new;
end $$;
create trigger redact_membership_confirmation after update of auth_user_id on public.people
  for each row execute function dream_private.redact_membership_confirmation();

revoke all on function public.enqueue_membership_confirmation(uuid,uuid),
 public.claim_membership_confirmations(uuid),public.begin_membership_confirmation(uuid,timestamptz,jsonb),
 public.finish_membership_confirmation(uuid,timestamptz,text,text)
 from public,anon,authenticated;
grant execute on function public.enqueue_membership_confirmation(uuid,uuid),
 public.claim_membership_confirmations(uuid),public.begin_membership_confirmation(uuid,timestamptz,jsonb),
 public.finish_membership_confirmation(uuid,timestamptz,text,text) to service_role;
revoke all on function dream_private.queue_membership_confirmation(),
 dream_private.redact_membership_confirmation() from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
