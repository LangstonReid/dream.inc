-- Only the server can issue, inspect or exchange an attendee email link.
create table dream_private.attendee_email_links (
  id uuid primary key,
  digest text unique not null check (digest ~ '^[a-f0-9]{64}$'),
  person_id uuid not null references public.people(id) on delete cascade,
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  scope_id uuid not null references public.scopes(id) on delete cascade,
  destination text not null check (destination ~ '^(/profile|/(matches|messages)/[a-f0-9-]{36})$'),
  source text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '14 days'),
  claim_id uuid, claim_until timestamptz,
  used_at timestamptz, revoked_at timestamptz,
  replacement_at timestamptz, replacement_due timestamptz,
  replacement_sent_at timestamptz, replacement_attempts int not null default 0
);
create index attendee_email_links_person on dream_private.attendee_email_links(person_id,created_at desc);
create index attendee_email_links_due on dream_private.attendee_email_links(replacement_due)
  where replacement_due is not null and replacement_sent_at is null and revoked_at is null;
create table dream_private.attendee_email_link_log (
  id bigint generated always as identity primary key,
  link_id uuid not null references dream_private.attendee_email_links(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  outcome text not null
);
create table dream_private.attendee_email_logout (
  person_id uuid primary key references public.people(id) on delete cascade,
  attempt uuid not null,
  fenced_until timestamptz not null
);
alter table dream_private.attendee_email_links enable row level security;
alter table dream_private.attendee_email_link_log enable row level security;
alter table dream_private.attendee_email_logout enable row level security;
revoke all on dream_private.attendee_email_links,dream_private.attendee_email_link_log,dream_private.attendee_email_logout
  from public,anon,authenticated,service_role;

create function dream_private.email_link_lock(p_person uuid) returns void
language sql set search_path='' as $$
  select pg_advisory_xact_lock(hashtextextended(p_person::text,326043))
$$;

-- Called on issuance, every press, and before a session or replacement leaves
-- the server. A privileged role in ANY room disqualifies the whole account.
create function dream_private.email_link_recipient(p_person uuid,p_scope uuid,p_destination text)
returns table(auth_user_id uuid, email text, first_name text, scope_id uuid)
language sql stable set search_path='' as $$
  with target as (
    select m.scope_id
    from public.matches m
    left join public.conversations c on c.match_id=m.id
    where p_person in (m.person_a,m.person_b) and m.intro_text is not null
      and m.blocked_by is null and m.declined_by_a_at is null and m.declined_by_b_at is null
      and (p_destination='/matches/'||m.id::text or
        (p_destination='/messages/'||c.id::text and m.unlocked_at is not null and
          m.accepted_by_a_at is not null and m.accepted_by_b_at is not null))
      and exists(select 1 from public.scope_memberships peer where peer.scope_id=m.scope_id
        and peer.person_id=case when m.person_a=p_person then m.person_b else m.person_a end and peer.left_at is null)
    union all
    select p_scope where p_destination='/profile'
  )
  select u.id,u.email,coalesce(nullif(split_part(trim(p.first_name),' ',1),''),'Guest'),s.id
  from target t
  join public.scopes s on s.id=t.scope_id and s.active
  left join public.events e on e.id=s.event_id
  join public.scope_memberships sm on sm.scope_id=s.id and sm.person_id=p_person
    and sm.left_at is null and sm.role='attendee' and sm.onboarding_completed_at is not null
  join public.people p on p.id=sm.person_id
  join auth.users u on u.id=p.auth_user_id and lower(u.email)=p.email
  where (p_scope is null or s.id=p_scope)
    and (s.event_id is null or (e.active and e.archived_at is null))
    and u.email_confirmed_at is not null and coalesce(u.banned_until,'-infinity'::timestamptz)<now()
    and u.deleted_at is null
    and lower(coalesce(u.raw_app_meta_data->>'role','')) not in ('admin','super_admin','superadmin','organizer','host')
    and not exists(select 1 from public.organizations o where o.owner_id=p.id)
    and not exists(select 1 from public.events oe where oe.owner_id=p.id)
    and not exists(select 1 from public.scope_memberships x where x.person_id=p.id and x.left_at is null and x.role in ('host','organizer'))
  limit 1
$$;

create function public.issue_attendee_email_link(p_id uuid,p_digest text,p_source text,p_person uuid,p_scope uuid,p_destination text,p_to text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; t dream_private.attendee_email_links%rowtype;
begin
  perform dream_private.email_link_lock(p_person);
  if exists(select 1 from dream_private.attendee_email_logout where person_id=p_person and fenced_until>now()) then return null; end if;
  select * into r from dream_private.email_link_recipient(p_person,p_scope,p_destination);
  if not found or lower(r.email) is distinct from lower(p_to) then return null; end if;
  if p_source like 'replacement:%' and not exists(
    select 1 from dream_private.attendee_email_links parent
    where 'replacement:'||parent.id::text=p_source and parent.person_id=p_person
      and parent.auth_user_id=r.auth_user_id and parent.scope_id=r.scope_id and parent.destination=p_destination
      and parent.revoked_at is null and parent.replacement_at>now()-interval '1 hour'
  ) then return null; end if;
  insert into dream_private.attendee_email_links(id,digest,source,person_id,auth_user_id,scope_id,destination)
  values(p_id,p_digest,p_source,p_person,r.auth_user_id,r.scope_id,p_destination) on conflict(source) do nothing;
  select * into t from dream_private.attendee_email_links where source=p_source;
  if t.person_id=p_person and t.auth_user_id=r.auth_user_id and t.scope_id=r.scope_id and t.destination=p_destination
    and t.revoked_at is null and t.expires_at>now() then
    return jsonb_build_object('id',t.id,'digest',t.digest);
  end if;
  return null;
end
$$;

create function public.access_attendee_email_link(p_digest text,p_user uuid,p_claim uuid,p_switch boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; t dream_private.attendee_email_links%rowtype;
begin
  select * into t from dream_private.attendee_email_links where digest=p_digest;
  if not found then return jsonb_build_object('status','unavailable'); end if;
  if p_claim is not null then
    perform dream_private.email_link_lock(t.person_id);
    select * into t from dream_private.attendee_email_links where id=t.id for update;
    if not found then return jsonb_build_object('status','unavailable'); end if;
  end if;
  select * into r from dream_private.email_link_recipient(t.person_id,t.scope_id,t.destination);
  if not found or t.auth_user_id<>r.auth_user_id or t.revoked_at is not null or exists(
      select 1 from dream_private.attendee_email_logout where person_id=t.person_id and fenced_until>now()) then
    if p_claim is not null then insert into dream_private.attendee_email_link_log(link_id,outcome) values(t.id,'ineligible'); end if;
    return jsonb_build_object('status','unavailable');
  end if;
  if p_user=r.auth_user_id then return jsonb_build_object('status','direct','destination',t.destination); end if;
  if p_claim is null or (p_user is not null and not p_switch) then
    return jsonb_build_object('status','preview','firstName',r.first_name,'switchAccount',p_user is not null);
  end if;
  if t.claim_until>now() then return jsonb_build_object('status','busy'); end if;
  if t.used_at is not null or t.expires_at<=now() then
    if t.replacement_at is null and not exists(select 1 from dream_private.attendee_email_links x
      where x.person_id=t.person_id and x.replacement_at>now()-interval '1 hour') then
      update dream_private.attendee_email_links set replacement_at=now(),replacement_due=now() where id=t.id;
      insert into dream_private.attendee_email_link_log(link_id,outcome) values(t.id,'replacement_queued');
      return jsonb_build_object('status','replace','id',t.id,
        'maskedEmail',left(r.email,1)||'•••@'||split_part(r.email,'@',2));
    end if;
    insert into dream_private.attendee_email_link_log(link_id,outcome) values(t.id,'replacement_limited');
    return jsonb_build_object('status','limited');
  end if;
  if exists(select 1 from dream_private.attendee_email_links x where x.person_id=t.person_id
    and x.claim_until>now() and x.revoked_at is null) then
    return jsonb_build_object('status','busy');
  end if;
  update dream_private.attendee_email_links set claim_id=p_claim,claim_until=now()+interval '1 minute' where id=t.id;
  insert into dream_private.attendee_email_link_log(link_id,outcome) values(t.id,'claimed');
  return jsonb_build_object('status','claimed','id',t.id,'authUserId',r.auth_user_id,'email',r.email,'destination',t.destination);
end
$$;

create function public.finish_attendee_email_link(p_id uuid,p_claim uuid,p_success boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare t dream_private.attendee_email_links%rowtype; valid boolean;
begin
  select * into t from dream_private.attendee_email_links where id=p_id;
  if not found then return false; end if;
  perform dream_private.email_link_lock(t.person_id);
  select * into t from dream_private.attendee_email_links where id=p_id for update;
  if not found or t.claim_id is distinct from p_claim or t.used_at is not null then return false; end if;
  valid:=p_success and t.claim_until>now() and t.expires_at>now() and t.revoked_at is null and exists(
    select 1 from dream_private.email_link_recipient(t.person_id,t.scope_id,t.destination) r where r.auth_user_id=t.auth_user_id);
  update dream_private.attendee_email_links set claim_id=null,claim_until=null,
    used_at=case when valid then now() else used_at end where id=t.id;
  insert into dream_private.attendee_email_link_log(link_id,outcome) values(t.id,
    case when valid then 'signed_in' when p_success then 'fenced' else 'exchange_failed' end);
  return valid;
end
$$;

create function public.revoke_attendee_email_links(p_user uuid)
returns void language plpgsql security definer set search_path='' as $$
declare person uuid;
begin
  select id into person from public.people where auth_user_id=p_user;
  if not found then return; end if;
  perform dream_private.email_link_lock(person);
  with revoked as (
    update dream_private.attendee_email_links set revoked_at=now()
    where person_id=person and revoked_at is null returning id
  ) insert into dream_private.attendee_email_link_log(link_id,outcome) select id,'revoked' from revoked;
end
$$;

create function public.begin_attendee_global_logout(p_user uuid,p_attempt uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare person uuid;
begin
  select id into person from public.people where auth_user_id=p_user;
  if not found then return true; end if;
  perform dream_private.email_link_lock(person);
  if exists(select 1 from dream_private.attendee_email_logout where person_id=person and fenced_until>now()) then return false; end if;
  insert into dream_private.attendee_email_logout(person_id,attempt,fenced_until)
  values(person,p_attempt,now()+interval '2 minutes')
  on conflict(person_id) do update set attempt=excluded.attempt,fenced_until=excluded.fenced_until;
  perform public.revoke_attendee_email_links(p_user);
  return true;
end
$$;

create function public.finish_attendee_global_logout(p_user uuid,p_attempt uuid)
returns void language sql security definer set search_path='' as $$
  delete from dream_private.attendee_email_logout l using public.people p
  where l.person_id=p.id and p.auth_user_id=p_user and l.attempt=p_attempt
$$;

create function dream_private.revoke_email_links_on_auth_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if old.encrypted_password is distinct from new.encrypted_password or old.email is distinct from new.email then
    perform public.revoke_attendee_email_links(new.id);
  end if;
  return new;
end
$$;
create trigger revoke_attendee_links_on_auth_change after update of encrypted_password,email on auth.users
  for each row execute function dream_private.revoke_email_links_on_auth_change();

create function public.claim_attendee_email_replacements(p_id uuid default null)
returns table(id uuid,person_id uuid,scope_id uuid,destination text,email text,first_name text,attempt int)
language sql security definer set search_path='' as $$
  with due as (
    select t.id,r.email,r.first_name from dream_private.attendee_email_links t
    cross join lateral dream_private.email_link_recipient(t.person_id,t.scope_id,t.destination) r
    where t.replacement_due<=now() and (p_id is null or t.id=p_id)
      and t.replacement_at>now()-interval '1 hour' and t.replacement_attempts<3
      and t.replacement_sent_at is null and t.revoked_at is null and t.auth_user_id=r.auth_user_id
    order by t.replacement_due limit 5 for update of t skip locked
  )
  update dream_private.attendee_email_links t set replacement_attempts=t.replacement_attempts+1,
    replacement_due=now()+interval '5 minutes' from due where t.id=due.id
  returning t.id,t.person_id,t.scope_id,t.destination,due.email,due.first_name,t.replacement_attempts
$$;

create function public.finish_attendee_email_replacement(p_id uuid,p_attempt int,p_sent boolean)
returns void language sql security definer set search_path='' as $$
  with finished as (
    update dream_private.attendee_email_links set
      replacement_due=case when p_sent then null else replacement_due end,
      replacement_sent_at=case when p_sent then now() else null end
    where id=p_id and replacement_attempts=p_attempt and replacement_sent_at is null returning id
  )
  insert into dream_private.attendee_email_link_log(link_id,outcome)
  select id,case when p_sent then 'replacement_submitted' else 'replacement_retry' end from finished
$$;

revoke execute on function
  public.issue_attendee_email_link(uuid,text,text,uuid,uuid,text,text),
  public.access_attendee_email_link(text,uuid,uuid,boolean),
  public.finish_attendee_email_link(uuid,uuid,boolean),
  public.revoke_attendee_email_links(uuid),
  public.begin_attendee_global_logout(uuid,uuid),
  public.finish_attendee_global_logout(uuid,uuid),
  public.claim_attendee_email_replacements(uuid),
  public.finish_attendee_email_replacement(uuid,int,boolean)
from public,anon,authenticated;
grant execute on function
  public.issue_attendee_email_link(uuid,text,text,uuid,uuid,text,text),
  public.access_attendee_email_link(text,uuid,uuid,boolean),
  public.finish_attendee_email_link(uuid,uuid,boolean),
  public.revoke_attendee_email_links(uuid),
  public.begin_attendee_global_logout(uuid,uuid),
  public.finish_attendee_global_logout(uuid,uuid),
  public.claim_attendee_email_replacements(uuid),
  public.finish_attendee_email_replacement(uuid,int,boolean)
to service_role;
