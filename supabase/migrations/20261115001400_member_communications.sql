-- All conversation writes and consent transitions serialize on the match row.
-- The browser never supplies identity and cannot read these tables directly.
alter table public.matches add column blocked_by uuid references public.people(id);
alter table public.matches add column moderation_note text;
create table public.conversation_messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id),
  sender_id uuid not null references public.people(id),
  client_id uuid not null,
  body text not null check(length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  unique(sender_id,client_id)
);
create index conversation_messages_history on public.conversation_messages(match_id,created_at,id);
create table public.communication_reports (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id),
  reporter_id uuid not null references public.people(id),
  reason text not null check(length(btrim(reason)) between 3 and 2000),
  status text not null default 'open' check(status in ('open','resolved')),
  resolved_by uuid references public.people(id),
  created_at timestamptz not null default now()
);
create table public.notification_preferences (
  person_id uuid primary key references public.people(id),
  email_introductions boolean not null default false,
  email_messages boolean not null default false,
  consent_at timestamptz not null default now()
);
create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id),
  match_id uuid not null references public.matches(id),
  message_id uuid references public.conversation_messages(id),
  kind text not null check(kind in ('introduction','message')),
  dedupe_key text not null unique,
  status text not null default 'pending' check(status in ('pending','sending','submitted','failed','cancelled')),
  attempts int not null default 0,
  provider_id text, failure text, locked_at timestamptz,
  created_at timestamptz not null default now()
);
create index notification_outbox_pending on public.notification_outbox(status,created_at);
alter table public.conversation_messages enable row level security;
alter table public.communication_reports enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_outbox enable row level security;
revoke all on public.conversation_messages,public.communication_reports,public.notification_preferences,public.notification_outbox from anon,authenticated;
grant all on public.conversation_messages,public.communication_reports,public.notification_preferences,public.notification_outbox to service_role;

create function public.queue_introduction_notification() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into notification_outbox(person_id,match_id,kind,dedupe_key)
    select p.person_id,new.id,'introduction',new.id::text||':'||p.person_id::text||':introduction'
    from notification_preferences p where p.person_id in (new.person_a,new.person_b) and p.email_introductions
    on conflict do nothing;
  return new;
end $$;
create trigger queue_introduction after insert on public.matches for each row execute function public.queue_introduction_notification();

create function public.communicate(p_actor uuid,p_action text,p_payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare target matches; msg conversation_messages; other_person uuid;
begin
  if auth.role()<>'service_role' or p_actor is null then raise exception 'Access denied'; end if;
  if p_action='preferences' then
    insert into notification_preferences(person_id,email_introductions,email_messages)
      values(p_actor,(p_payload->>'introductions')::boolean,(p_payload->>'messages')::boolean)
      on conflict(person_id) do update set email_introductions=excluded.email_introductions,
        email_messages=excluded.email_messages,consent_at=now();
    return '{}'::jsonb;
  end if;
  if p_action='inbox' then
    return jsonb_build_object('threads',coalesce((
      select jsonb_agg(jsonb_build_object('id',m.id,'personId',p.id,'name',concat_ws(' ',p.first_name,p.last_name),
        'eventId',ev.legacy_id,'eventName',s.name,'reason',coalesce(m.intro_text,'Your organizer suggested this introduction.'),
        'accepted',case when m.person_a=p_actor then m.accepted_by_a_at is not null else m.accepted_by_b_at is not null end,
        'unlocked',m.unlocked_at is not null and m.blocked_by is null,'blocked',m.blocked_by is not null,
        'declined',m.declined_by_a_at is not null or m.declined_by_b_at is not null,
        'messages',case when m.unlocked_at is not null and m.blocked_by is null then
          coalesce((select jsonb_agg(to_jsonb(x) order by x."at",x.id) from
            (select cm.id,case when cm.sender_id=p_actor then 'me' else 'them' end as "from",cm.body as text,cm.created_at as "at"
             from conversation_messages cm where cm.match_id=m.id order by cm.created_at desc,cm.id desc limit 200) x),'[]'::jsonb)
          else '[]'::jsonb end,
        'notifications',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'kind',n.kind,'status',n.status,'failure',n.failure))
          from notification_outbox n where n.match_id=m.id and n.person_id=p_actor),'[]'::jsonb)
      ) order by m.created_at desc)
      from matches m join people p on p.id=case when m.person_a=p_actor then m.person_b else m.person_a end
      join scopes s on s.id=m.scope_id left join events ev on ev.id=s.event_id
      where p_actor in (m.person_a,m.person_b)
      and exists(select 1 from scope_memberships sm where sm.scope_id=m.scope_id and sm.person_id=p_actor and sm.left_at is null)
      and exists(select 1 from scope_memberships sm where sm.scope_id=m.scope_id and sm.person_id=p.id and sm.left_at is null)
    ),'[]'::jsonb),'preferences',coalesce((select jsonb_build_object('introductions',email_introductions,'messages',email_messages)
      from notification_preferences where person_id=p_actor),'{"introductions":false,"messages":false}'::jsonb));
  end if;
  if p_action='reports' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'matchId',r.match_id,'reason',r.reason,'status',r.status,'createdAt',r.created_at))
      from communication_reports r join matches m on m.id=r.match_id
      where exists(select 1 from scope_memberships sm where sm.scope_id=m.scope_id and sm.person_id=p_actor
        and sm.left_at is null and sm.role in ('host','organizer'))),'[]'::jsonb);
  end if;
  if p_action='retry_notification' then
    update notification_outbox n set status='pending',failure=null
      where n.id=(p_payload->>'notificationId')::uuid and n.person_id=p_actor and n.status='failed'
      and n.attempts<5 and n.created_at>now()-interval '23 hours'
      and exists(select 1 from matches mm join scope_memberships sm on sm.scope_id=mm.scope_id
        where mm.id=n.match_id and sm.person_id=p_actor and sm.left_at is null);
    if not found then raise exception 'Notification cannot be retried'; end if;
    return '{}'::jsonb;
  end if;
  if p_action='send' then
    perform pg_advisory_xact_lock(hashtextextended(p_actor::text,42));
  end if;
  select * into target from matches where id=(p_payload->>'matchId')::uuid for update;
  if target.id is null then raise exception 'Access denied'; end if;
  if p_action='moderate' then
    if not exists(select 1 from scope_memberships sm where sm.scope_id=target.scope_id and sm.person_id=p_actor
        and sm.left_at is null and sm.role in ('host','organizer')) then raise exception 'Access denied'; end if;
    -- Resolving a report never reopens a blocked conversation or overrides consent.
    update communication_reports set status='resolved',resolved_by=p_actor where id=(p_payload->>'reportId')::uuid and match_id=target.id;
    update matches set blocked_by=coalesce(blocked_by,p_actor),moderation_note='Closed by community moderation' where id=target.id;
    update notification_outbox set status='cancelled',failure='Conversation closed' where match_id=target.id and status in ('pending','failed');
    return '{}'::jsonb;
  end if;
  if p_actor not in (target.person_a,target.person_b) or
    (select count(*) from scope_memberships where scope_id=target.scope_id and person_id in (target.person_a,target.person_b) and left_at is null)<>2
    then raise exception 'Access denied'; end if;
  other_person:=case when target.person_a=p_actor then target.person_b else target.person_a end;
  if p_action='block' or p_action='report' then
    update matches set blocked_by=coalesce(blocked_by,p_actor) where id=target.id;
    update notification_outbox set status='cancelled',failure='Conversation blocked' where match_id=target.id and status in ('pending','failed');
    if p_action='report' then
      insert into communication_reports(match_id,reporter_id,reason) values(target.id,p_actor,p_payload->>'reason');
    end if;
    return '{}'::jsonb;
  end if;
  if p_action='send' then
    if target.unlocked_at is null or target.blocked_by is not null or target.declined_by_a_at is not null or target.declined_by_b_at is not null then
      raise exception 'Both members must consent before messaging'; end if;
    if not exists(select 1 from conversation_messages where sender_id=p_actor and client_id=(p_payload->>'clientId')::uuid)
      and (select count(*) from conversation_messages where sender_id=p_actor and created_at>now()-interval '1 minute')>=20
      then raise exception 'Message limit reached. Please wait one minute.'; end if;
    insert into conversation_messages(match_id,sender_id,client_id,body)
      values(target.id,p_actor,(p_payload->>'clientId')::uuid,btrim(p_payload->>'text'))
      on conflict(sender_id,client_id) do nothing returning * into msg;
    if msg.id is null then
      select * into msg from conversation_messages where sender_id=p_actor and client_id=(p_payload->>'clientId')::uuid;
      if msg.match_id<>target.id or msg.body<>btrim(p_payload->>'text') then raise exception 'Message retry does not match original'; end if;
    else
      insert into notification_outbox(person_id,match_id,message_id,kind,dedupe_key)
        select other_person,target.id,msg.id,'message',msg.id::text||':message'
        from notification_preferences where person_id=other_person and email_messages;
    end if;
    return to_jsonb(msg);
  end if;
  raise exception 'Unknown communication action';
end $$;

-- Claim a bounded batch using a lease. Failed sends are explicitly retried by
-- the recipient; stale leases recover within the provider's idempotency window.
create function public.claim_notifications() returns setof public.notification_outbox
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  update notification_outbox set status='failed',failure='Delivery outcome unknown. Check email before retrying.'
    where status='sending' and locked_at<now()-interval '23 hours';
  return query with pending as (
    select id from notification_outbox where status='pending' or
      (status='sending' and locked_at<now()-interval '2 minutes')
    order by created_at for update skip locked limit 5
  ) update notification_outbox n set status='sending',locked_at=now(),attempts=attempts+1
    from pending where n.id=pending.id returning n.*;
end $$;
revoke all on function public.communicate(uuid,text,jsonb),public.claim_notifications(),public.queue_introduction_notification() from public,anon,authenticated;
grant execute on function public.communicate(uuid,text,jsonb),public.claim_notifications() to service_role;

create or replace function public.respond_to_match(p_actor uuid,p_match uuid,p_accept boolean)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare m matches;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  select * into m from matches where id=p_match for update;
  if m.id is null or p_actor is null or p_actor not in (m.person_a,m.person_b) or
    (select count(*) from scope_memberships where scope_id=m.scope_id and person_id in (m.person_a,m.person_b) and left_at is null)<>2
    then raise exception 'Access denied'; end if;
  if p_accept and m.blocked_by is not null then raise exception 'Access denied'; end if;
  if p_actor=m.person_a then
    update matches set unlocked_at=null,accepted_by_a_at=case when p_accept then coalesce(accepted_by_a_at,now()) else null end,
      declined_by_a_at=case when p_accept then null else now() end where id=p_match;
  else
    update matches set unlocked_at=null,accepted_by_b_at=case when p_accept then coalesce(accepted_by_b_at,now()) else null end,
      declined_by_b_at=case when p_accept then null else now() end where id=p_match;
  end if;
  update matches set unlocked_at=case when accepted_by_a_at is not null and accepted_by_b_at is not null
    then coalesce(unlocked_at,now()) else null end where id=p_match;
  if not p_accept then
    update notification_outbox set status='cancelled',failure='Consent withdrawn' where match_id=p_match and status in ('pending','failed');
  end if;
end $$;
notify pgrst,'reload schema';
