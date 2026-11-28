-- Additive member management. No account, entry, message or match history is deleted.
create index conversation_messages_sender_activity on public.conversation_messages(sender_id,created_at desc);
create index matches_member_b on public.matches(scope_id,person_b);
create table public.community_invitations (
  id uuid primary key default gen_random_uuid(),
  scope_id uuid not null references public.scopes(id),
  email text not null check(email=lower(email)),
  display_name text not null,
  invited_by uuid not null references public.people(id),
  accepted_person_id uuid references public.people(id),
  status text not null default 'pending' check(status in ('pending','accepted','cancelled')),
  created_at timestamptz not null default now(),
  last_sent_at timestamptz,
  unique(scope_id,email)
);
create table public.community_invitation_deliveries (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.community_invitations(id),
  status text not null default 'pending' check(status in ('pending','submitted','failed','cancelled')),
  provider_id text,
  attempted_at timestamptz not null default now()
);
create table public.community_member_actions (
  id uuid primary key default gen_random_uuid(),
  scope_id uuid not null references public.scopes(id),
  actor_id uuid not null references public.people(id),
  person_id uuid references public.people(id),
  invitation_id uuid references public.community_invitations(id),
  action text not null check(action in ('removed','invited','reinvited')),
  created_at timestamptz not null default now()
);
alter table public.community_invitations enable row level security;
alter table public.community_invitation_deliveries enable row level security;
alter table public.community_member_actions enable row level security;
revoke all on public.community_invitations,public.community_invitation_deliveries,public.community_member_actions from anon,authenticated;
grant all on public.community_invitations,public.community_invitation_deliveries,public.community_member_actions to service_role;

create function public.organizer_member_directory(p_actor uuid,p_scope uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if not exists(select 1 from public.scope_memberships where scope_id=p_scope and person_id=p_actor
    and role in ('host','organizer') and left_at is null) then raise exception 'Access denied'; end if;
  select coalesce(jsonb_agg(row_data order by sort_name),'[]'::jsonb) into result from (
    select p.display_name sort_name,jsonb_build_object(
      'person',jsonb_build_object('id',coalesce(p.auth_user_id,p.id),'name',coalesce(nullif(trim(p.first_name||' '||p.last_name),''),nullif(p.display_name,''),p.email),
        'email',p.email,'bio',coalesce(d.data#>>'{profile,northStar}',''),
        'trying','','help','','dream',coalesce(d.data#>>'{profile,dreams,0,text}',''),'dreamShort','',
        'give',coalesce(d.data#>>'{profile,gives,0,text}',''),'giveShort','','theme','general','giveCategory','Skills',
        'dreamEntries',coalesce((select jsonb_agg(x->>'text') from jsonb_array_elements(d.data#>'{profile,dreams}') x),'[]'::jsonb),
        'giveEntries',coalesce((select jsonb_agg(x->>'text') from jsonb_array_elements(d.data#>'{profile,gives}') x),'[]'::jsonb),
        'eventIds',jsonb_build_array(e.legacy_id),'status',case when m.onboarding_completed_at is null then 'onboarding' else 'network' end,
        'joinedAt',m.joined_at),
      'role',m.role,'joinedAt',m.joined_at,
      'invitedAt',(select i.created_at from public.community_invitations i where i.scope_id=p_scope
        and (i.accepted_person_id=p.id or i.email=p.email) order by i.created_at desc limit 1),
      'lastActiveAt',greatest(m.joined_at,m.onboarding_completed_at,
        (select u.last_sign_in_at from auth.users u where u.id=p.auth_user_id),
        (select max(en.updated_at) from public.entries en where en.scope_id=p_scope and en.person_id=p.id),
        (select max(cm.created_at) from public.conversation_messages cm where cm.sender_id=p.id)),
      'matches',(select count(*) from public.matches mt where mt.scope_id=p_scope and p.id in (mt.person_a,mt.person_b)),
      'dreamsHelped',(select count(*) from public.entries en where en.scope_id=p_scope and en.person_id=p.id and en.side='dream' and en.state='fulfilled'),
      'helpedOthers',null,
      'links',coalesce((select jsonb_object_agg(k.key,k.value) from jsonb_each_text(
        coalesce(d.data#>'{profile,links}','{}'::jsonb)||jsonb_strip_nulls(jsonb_build_object('linkedin',d.data#>>'{profile,linkedin}'))
      ) k where k.key in ('linkedin','instagram','website','youtube','resume')
        and d.data#>>array['profile','visibility',k.key]='true' and k.value ~ '^https?://'),'{}'::jsonb),
      'photoUrl',case when coalesce(m.profile_settings#>>'{profile,photoUrl}',p.account_settings->>'photoUrl') ~ '^https?://'
        then coalesce(m.profile_settings#>>'{profile,photoUrl}',p.account_settings->>'photoUrl') else null end,
      'canRemove',m.role='attendee' and m.person_id<>p_actor,'canReinvite',false
    ) row_data
    from public.scope_memberships m join public.people p on p.id=m.person_id
    join public.scopes s on s.id=m.scope_id join public.events e on e.id=s.event_id
    cross join lateral (select public.capture_profile_json(p.id,p_scope) data) d
    where m.scope_id=p_scope and m.left_at is null
      and (m.role='attendee' or m.onboarding_completed_at is not null)
    union all
    select i.display_name,jsonb_build_object(
      'person',jsonb_build_object('id','invitation:'||i.id,'name',i.display_name,'email',i.email,'bio','',
        'trying','','help','','dream','','dreamShort','','give','','giveShort','','theme','general','giveCategory','Skills',
        'dreamEntries','[]'::jsonb,'giveEntries','[]'::jsonb,'eventIds',jsonb_build_array(e.legacy_id),
        'status','invited','joinedAt',i.created_at),
      'role','attendee','joinedAt',null,'invitedAt',i.created_at,'lastActiveAt',null,'matches',0,
      'dreamsHelped',null,'helpedOthers',null,'links','{}'::jsonb,
      'canRemove',true,'canReinvite',true,'invitationId',i.id
    )
    from public.community_invitations i join public.scopes s on s.id=i.scope_id join public.events e on e.id=s.event_id
    where i.scope_id=p_scope and i.status='pending' and not exists(
      select 1 from public.scope_memberships m join public.people p on p.id=m.person_id
      where m.scope_id=p_scope and m.left_at is null and p.email=i.email)
  ) rows;
  return result;
end $$;

create function public.organizer_member_action(p_actor uuid,p_scope uuid,p_operation text,p_person text default null,
  p_email text default null,p_name text default null) returns jsonb
language plpgsql set search_path='' as $$
declare target public.scope_memberships; invitation public.community_invitations;
  delivery public.community_invitation_deliveries; person uuid; ev public.events;
begin
  -- Serialize membership/invitation changes within this community, including simultaneous resend clicks.
  perform 1 from public.scopes where id=p_scope for update;
  if not exists(select 1 from public.scope_memberships where scope_id=p_scope and person_id=p_actor
    and role in ('host','organizer') and left_at is null) then raise exception 'Access denied'; end if;
  select e.* into ev from public.events e join public.scopes s on s.event_id=e.id where s.id=p_scope;
  if ev.id is null or ev.archived_at is not null then raise exception 'Community not found'; end if;
  if p_person like 'invitation:%' then
    select * into invitation from public.community_invitations where scope_id=p_scope and id::text=substring(p_person from 12) for update;
    if invitation.id is null then raise exception 'Member not found'; end if;
  end if;
  if p_operation='remove' then
    if invitation.id is not null then
      if invitation.status='accepted' then raise exception 'This person has already joined'; end if;
      update public.community_invitations set status='cancelled' where id=invitation.id;
      update public.community_invitation_deliveries set status='cancelled' where invitation_id=invitation.id and status in ('pending','failed');
    else
      select m.* into target from public.scope_memberships m join public.people p on p.id=m.person_id
        where m.scope_id=p_scope and (p.id::text=p_person or p.auth_user_id::text=p_person) for update of m;
      if target.person_id is null then raise exception 'Member not found'; end if;
      if target.role<>'attendee' or target.person_id=p_actor then raise exception 'Community team members cannot be removed here'; end if;
      person:=target.person_id;
      update public.scope_memberships set left_at=coalesce(left_at,now()) where scope_id=p_scope and person_id=person;
      update public.entries set state='paused',updated_at=now() where scope_id=p_scope and person_id=person and state='active';
      update public.pair_scores set status='withdrawn',updated_at=now() where scope_id=p_scope
        and person in (person_a,person_b) and status<>'accepted';
      update public.community_invitations set status='cancelled' where scope_id=p_scope
        and (accepted_person_id=person or email=(select email from public.people where id=person));
      update public.notification_outbox set status='cancelled' where status in ('pending','failed') and match_id in
        (select id from public.matches where scope_id=p_scope and person in (person_a,person_b));
      update public.membership_confirmation_outbox set status='cancelled' where scope_id=p_scope and person_id=person and status in ('pending','failed');
    end if;
    insert into public.community_member_actions(scope_id,actor_id,person_id,invitation_id,action)
      values(p_scope,p_actor,person,invitation.id,'removed');
    return jsonb_build_object('removed',true);
  end if;
  if p_operation='invite' then
    if not ev.active or ev.registration_closed then raise exception 'This community is not accepting new members'; end if;
    select * into invitation from public.community_invitations where scope_id=p_scope and email=p_email for update;
    if invitation.id is not null and invitation.status='accepted' then raise exception 'This person has already joined'; end if;
    if invitation.id is null then
      insert into public.community_invitations(scope_id,email,display_name,invited_by)
        values(p_scope,p_email,p_name,p_actor) returning * into invitation;
    elsif invitation.status='cancelled' then
      update public.community_invitations set status='pending',display_name=p_name,invited_by=p_actor,created_at=now()
        where id=invitation.id returning * into invitation;
    end if;
  elsif p_operation<>'reinvite' then raise exception 'Unknown member action';
  end if;
  if invitation.id is null or invitation.status<>'pending' then raise exception 'Only pending invitations can be resent'; end if;
  if not ev.active or ev.registration_closed then raise exception 'This community is not accepting new members'; end if;
  if exists(select 1 from public.scope_memberships m join public.people p on p.id=m.person_id
    where m.scope_id=p_scope and m.left_at is null and p.email=invitation.email) then raise exception 'This person has already joined'; end if;
  if invitation.last_sent_at>now()-interval '1 minute' then raise exception 'Please wait a minute before sending another invitation'; end if;
  if (select count(*) from public.community_invitation_deliveries d join public.community_invitations i on i.id=d.invitation_id
    where i.scope_id=p_scope and d.attempted_at>now()-interval '1 hour')>=100 then
    raise exception 'This community has reached its invitation limit. Please try again later';
  end if;
  -- A failed/unknown submission retains its provider idempotency key on manual retry.
  select * into delivery from public.community_invitation_deliveries where invitation_id=invitation.id
    and status in ('pending','failed') order by attempted_at desc limit 1 for update;
  if delivery.id is null then
    insert into public.community_invitation_deliveries(invitation_id) values(invitation.id) returning * into delivery;
  else
    update public.community_invitation_deliveries set attempted_at=now(),status='pending' where id=delivery.id returning * into delivery;
  end if;
  update public.community_invitations set last_sent_at=now() where id=invitation.id;
  insert into public.community_member_actions(scope_id,actor_id,invitation_id,action)
    values(p_scope,p_actor,invitation.id,case when p_operation='invite' then 'invited' else 'reinvited' end);
  return jsonb_build_object('deliveryId',delivery.id,'invitationId',invitation.id,'email',invitation.email,
    'name',invitation.display_name,'eventName',ev.name,'token',ev.token);
end $$;

create function public.accept_community_invitation() returns trigger language plpgsql set search_path='' as $$
begin
  if new.left_at is null then
    update public.community_invitations set status='accepted',accepted_person_id=new.person_id where scope_id=new.scope_id and status='pending'
      and email=(select email from public.people where id=new.person_id);
  end if;
  return new;
end $$;
create trigger accept_community_invitation after insert or update of left_at,onboarding_completed_at on public.scope_memberships
for each row execute function public.accept_community_invitation();

-- Account erasure must not leave the new invitation directory retaining contacts.
create function public.redact_erased_member_invitations() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if old.auth_user_id is not null and new.auth_user_id is null then
    update public.community_invitation_deliveries set status='cancelled'
      where status in ('pending','failed') and invitation_id in
        (select id from public.community_invitations where accepted_person_id=old.id or email=old.email);
    update public.community_invitations set email='removed+'||id::text||'@example.invalid',
      display_name='Former member',status='cancelled' where accepted_person_id=old.id or email=old.email;
  end if;
  return new;
end $$;
create trigger redact_erased_member_invitations after update of auth_user_id on public.people
for each row execute function public.redact_erased_member_invitations();

revoke all on function public.organizer_member_directory(uuid,uuid),public.organizer_member_action(uuid,uuid,text,text,text,text),
  public.accept_community_invitation(),public.redact_erased_member_invitations() from public,anon,authenticated;
grant execute on function public.organizer_member_directory(uuid,uuid),public.organizer_member_action(uuid,uuid,text,text,text,text) to service_role;
