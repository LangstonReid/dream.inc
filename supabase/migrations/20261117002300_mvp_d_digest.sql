-- Event-local scheduling needs an explicit IANA zone. Never guess from the
-- server, an attendee, a location label, or a fixed UTC offset.
alter table public.events add column digest_timezone text;
create function public.validate_digest_timezone() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
  if new.digest_timezone is not null and not exists(
    select 1 from pg_timezone_names where name=new.digest_timezone
      and (name='UTC' or position('/' in name)>0)
  ) then raise exception 'Digest timezone must be a valid IANA timezone'; end if;
  return new;
end $$;
create trigger validate_digest_timezone before insert or update of digest_timezone on public.events
  for each row execute function public.validate_digest_timezone();

create table public.organizer_digest_watermarks (
  event_id uuid not null references public.events(id),
  person_id uuid not null references public.people(id),
  through_at timestamptz not null,
  primary key(event_id,person_id)
);
create table public.organizer_digest_outbox (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id),
  scope_id uuid not null references public.scopes(id),
  person_id uuid not null references public.people(id),
  local_date date not null,
  due_at timestamptz not null,
  timezone text not null,
  band int not null check(band in (50,60,75)),
  event_name text not null,
  event_legacy_id text not null,
  host text not null,
  to_email text not null,
  reply_to text not null,
  pairs jsonb not null check(jsonb_typeof(pairs)='array' and jsonb_array_length(pairs)>0),
  mail jsonb,
  status text not null default 'pending' check(status in ('pending','sending','submitted','failed','cancelled')),
  attempts int not null default 0 check(attempts between 0 and 3),
  retry_at timestamptz not null default now(),
  first_attempt_at timestamptz,
  lease_token uuid,
  locked_at timestamptz,
  provider_id text unique,
  failure text,
  created_at timestamptz not null default now(),
  unique(event_id,person_id,local_date)
);
-- Reserve each pair when the immutable daily snapshot is created. An exhausted
-- ambiguous send must not be silently replayed tomorrow with a different key.
create table public.organizer_digest_items (
  event_id uuid not null references public.events(id),
  person_id uuid not null references public.people(id),
  person_a uuid not null references public.people(id),
  person_b uuid not null references public.people(id),
  digest_id uuid not null references public.organizer_digest_outbox(id),
  primary key(event_id,person_id,person_a,person_b)
);
create index organizer_digest_pending on public.organizer_digest_outbox(status,retry_at);
alter table public.organizer_digest_watermarks enable row level security;
alter table public.organizer_digest_outbox enable row level security;
alter table public.organizer_digest_items enable row level security;
revoke all on public.organizer_digest_watermarks,public.organizer_digest_outbox,public.organizer_digest_items from public,anon,authenticated;
grant all on public.organizer_digest_watermarks,public.organizer_digest_outbox,public.organizer_digest_items to service_role;

-- Reuse the existing message log and verified webhook without synthetic matches.
alter table public.message_log alter column outbox_id drop not null;
alter table public.message_log alter column match_id drop not null;
alter table public.message_log add column digest_outbox_id uuid unique references public.organizer_digest_outbox(id);
alter table public.message_log add column event_id uuid references public.events(id);
alter table public.message_log add constraint message_log_notification_identity check(
  (outbox_id is not null and match_id is not null and digest_outbox_id is null) or
  (outbox_id is null and match_id is null and digest_outbox_id is not null and event_id is not null)
);

-- Pure service-only projection for both dry runs and durable discovery. p_at is
-- a test/operations clock, never a browser-provided scheduling input.
create function public.preview_organizer_digests(p_at timestamptz default now()) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  with scheduled as (
    select e.id event_id,s.id scope_id,e.name event_name,e.legacy_id event_legacy_id,
      e.digest_timezone timezone,(e.presentation->>'strictness')::int band,
      (p_at at time zone e.digest_timezone)::date local_date,
      (((p_at at time zone e.digest_timezone)::date+time '09:00') at time zone e.digest_timezone) due_at,
      coalesce(nullif(s.branding->>'organizerDisplayName',''),nullif(e.presentation->>'host',''),
        nullif(concat_ws(' ',owner.first_name,owner.last_name),'')) host,owner.email reply_to
    from events e join scopes s on s.event_id=e.id join people owner on owner.id=e.owner_id
    where e.active and s.active and e.digest_timezone is not null
      and coalesce(e.presentation->>'strictness','') in ('50','60','75')
  ), eligible as (
    select t.*,sm.person_id,p.email to_email,
      coalesce(w.through_at,'-infinity'::timestamptz) through_at
    from scheduled t join scope_memberships sm on sm.scope_id=t.scope_id and sm.left_at is null and sm.role in ('host','organizer')
    join people p on p.id=sm.person_id
    left join organizer_digest_watermarks w on w.event_id=t.event_id and w.person_id=sm.person_id
    where p_at>=t.due_at and t.host is not null and p.email<>''
      and not exists(select 1 from organizer_digest_outbox o where o.event_id=t.event_id
        and o.person_id=sm.person_id and o.local_date=t.local_date)
  )
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into result from (
    select e.*,pairs.pairs from eligible e cross join lateral (
      select jsonb_agg(jsonb_build_object('person_a',ps.person_a,'person_b',ps.person_b,
        'name_a',concat_ws(' ',a.first_name,a.last_name),'name_b',concat_ws(' ',b.first_name,b.last_name),
        'score',ps.headline_score) order by ps.headline_score desc,ps.person_a,ps.person_b) pairs
      from pair_scores ps join people a on a.id=ps.person_a join people b on b.id=ps.person_b
      where ps.scope_id=e.scope_id and ps.status in ('new','seen') and ps.headline_score>=e.band
        and ps.computed_at>e.through_at and ps.computed_at<=e.due_at
        and not exists(select 1 from matches m where m.scope_id=ps.scope_id
          and m.person_a=ps.person_a and m.person_b=ps.person_b)
        and (select count(*) from scope_memberships m where m.scope_id=e.scope_id
          and m.person_id in (ps.person_a,ps.person_b) and m.left_at is null)=2
        and not exists(select 1 from organizer_digest_items i where i.event_id=e.event_id
          and i.person_id=e.person_id and i.person_a=ps.person_a and i.person_b=ps.person_b)
    ) pairs where pairs.pairs is not null
  ) x;
  return result;
end $$;

create function public.organizer_digest_configuration_issues() returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('event_id',e.id,'code',
    case when e.digest_timezone is null then 'missing_event_timezone' else 'invalid_event_strictness' end))
    from events e where e.active and (e.digest_timezone is null or
      coalesce(e.presentation->>'strictness','') not in ('50','60','75'))),'[]'::jsonb);
end $$;

create function public.discover_organizer_digests(p_at timestamptz default now()) returns int
language plpgsql security definer set search_path=public,pg_temp as $$
declare item jsonb;target uuid;queued int:=0;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  -- Serialize discovery only, not transports or scoring. Re-read after lock.
  perform pg_advisory_xact_lock(170023);
  for item in select value from jsonb_array_elements(preview_organizer_digests(p_at)) loop
    insert into organizer_digest_outbox(event_id,scope_id,person_id,local_date,due_at,timezone,band,
      event_name,event_legacy_id,host,to_email,reply_to,pairs)
      values((item->>'event_id')::uuid,(item->>'scope_id')::uuid,(item->>'person_id')::uuid,
        (item->>'local_date')::date,(item->>'due_at')::timestamptz,item->>'timezone',(item->>'band')::int,
        item->>'event_name',item->>'event_legacy_id',item->>'host',item->>'to_email',item->>'reply_to',item->'pairs')
      on conflict(event_id,person_id,local_date) do nothing returning id into target;
    if target is not null then
      insert into organizer_digest_items(event_id,person_id,person_a,person_b,digest_id)
        select (item->>'event_id')::uuid,(item->>'person_id')::uuid,(p->>'person_a')::uuid,(p->>'person_b')::uuid,target
        from jsonb_array_elements(item->'pairs') p;
      queued:=queued+1;
    end if;
    target:=null;
  end loop;
  return queued;
end $$;

create function public.claim_organizer_digests() returns setof public.organizer_digest_outbox
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  update organizer_digest_outbox set status='failed',failure='Submission outcome unknown; automatic retry stopped'
    where status in ('pending','sending','failed') and first_attempt_at<now()-interval '23 hours';
  return query with pending as (
    select id from organizer_digest_outbox where attempts<3 and retry_at<=now()
      and (first_attempt_at is null or first_attempt_at>now()-interval '23 hours')
      and (status in ('pending','failed') or (status='sending' and locked_at<now()-interval '2 minutes'))
    order by due_at,id for update skip locked limit 5
  ) update organizer_digest_outbox o set status='sending',locked_at=clock_timestamp(),lease_token=gen_random_uuid(),
      attempts=o.attempts+1,first_attempt_at=coalesce(o.first_attempt_at,now())
    from pending where o.id=pending.id returning o.*;
end $$;

create function public.begin_organizer_digest(p_id uuid,p_lease uuid,p_mail jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare target organizer_digest_outbox;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  select * into target from organizer_digest_outbox where id=p_id and lease_token=p_lease and status='sending' for update;
  if target.id is null then return null; end if;
  if not exists(select 1 from scope_memberships sm join scopes s on s.id=sm.scope_id
    join events e on e.id=s.event_id join people p on p.id=sm.person_id
    where sm.scope_id=target.scope_id and sm.person_id=target.person_id and sm.left_at is null
      and sm.role in ('host','organizer') and s.active and e.active and p.email=target.to_email) then
    update organizer_digest_outbox set status='cancelled',failure='Organizer or event no longer eligible' where id=target.id;
    update message_log set status='cancelled',updated_at=now() where digest_outbox_id=target.id and provider_id is null;
    return null;
  end if;
  update organizer_digest_outbox set mail=coalesce(mail,p_mail) where id=target.id returning * into target;
  insert into message_log(digest_outbox_id,event_id,email_type,person_id,status,attempts)
    values(target.id,target.event_id,'organizer_digest',target.person_id,'sending',target.attempts)
    on conflict(digest_outbox_id) do update set attempts=excluded.attempts,updated_at=now()
      where message_log.provider_id is null and message_log.status in ('sending','failed');
  if not found then return null; end if;
  return target.mail;
end $$;

create function public.finish_organizer_digest(p_id uuid,p_lease uuid,p_status text,p_provider_id text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare target organizer_digest_outbox;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  if p_status not in ('submitted','failed') or (p_status='submitted' and nullif(p_provider_id,'') is null) then
    raise exception 'Invalid digest completion'; end if;
  if p_provider_id is not null then perform pg_advisory_xact_lock(hashtextextended(p_provider_id,21)); end if;
  update organizer_digest_outbox set status=p_status,provider_id=coalesce(p_provider_id,provider_id),
    failure=case when p_status='failed' then 'Email submission could not be confirmed' else null end,
    retry_at=now()+interval '1 minute'*power(2,attempts)
    where id=p_id and lease_token=p_lease and status='sending' returning * into target;
  if target.id is null then return; end if;
  update message_log set status=p_status,provider_id=coalesce(p_provider_id,provider_id),
    failure=target.failure,updated_at=now() where digest_outbox_id=target.id and status not in ('delivered','bounced');
  update message_log l set status=case e.event_type when 'email.bounced' then 'bounced' else 'delivered' end,
    last_event_at=e.occurred_at,updated_at=now()
    from (select * from notification_webhook_events where provider_id=p_provider_id
      order by (event_type='email.bounced') desc,occurred_at desc limit 1) e
    where l.digest_outbox_id=target.id and l.status<>'bounced';
  if p_status='submitted' then
    insert into organizer_digest_watermarks(event_id,person_id,through_at) values(target.event_id,target.person_id,target.due_at)
      on conflict(event_id,person_id) do update set through_at=greatest(organizer_digest_watermarks.through_at,excluded.through_at);
  end if;
end $$;

revoke all on function public.validate_digest_timezone(),public.preview_organizer_digests(timestamptz),
  public.organizer_digest_configuration_issues(),public.discover_organizer_digests(timestamptz),
  public.claim_organizer_digests(),public.begin_organizer_digest(uuid,uuid,jsonb),public.finish_organizer_digest(uuid,uuid,text,text)
  from public,anon,authenticated;
grant execute on function public.preview_organizer_digests(timestamptz),public.organizer_digest_configuration_issues(),
  public.discover_organizer_digests(timestamptz),public.claim_organizer_digests(),
  public.begin_organizer_digest(uuid,uuid,jsonb),public.finish_organizer_digest(uuid,uuid,text,text) to service_role;
notify pgrst,'reload schema';
