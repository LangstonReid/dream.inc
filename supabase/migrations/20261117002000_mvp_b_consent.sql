-- Pending introductions retain their exact versions. Capacity is consumed only
-- once, at mutual consent. Existing capacity accounting is preserved.
alter table public.matches add column if not exists declined_by_a_at timestamptz;
alter table public.matches add column if not exists declined_by_b_at timestamptz;
alter table public.matches add column capacity_counted_at timestamptz;
alter table public.matches add column intro_claimed_at timestamptz;
update public.matches set capacity_counted_at=accepted_at;
alter table public.matches add constraint matches_decline_prevents_unlock
  check(unlocked_at is null or (declined_by_a_at is null and declined_by_b_at is null)) not valid;

create or replace function public.pair_action(p_actor uuid,p_scope uuid,p_a uuid,p_b uuid,p_action text) returns uuid
language plpgsql security definer set search_path='' as $$
declare p public.pair_scores; s public.match_scores; give_entry public.entries; cap int; mid uuid; fps text[];
begin
  if auth.role()<>'service_role' or p_actor is null then raise exception 'Access denied'; end if;
  if not exists(select 1 from public.scope_memberships where person_id=p_actor and scope_id=p_scope and role in ('organizer','host') and left_at is null) then
    raise exception 'Organizer access required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_scope::text,42));
  select * into p from public.pair_scores where scope_id=p_scope and person_a=least(p_a,p_b) and person_b=greatest(p_a,p_b) for update;
  if not found then raise exception 'Pair not found'; end if;
  if p_action='seen' then
    update public.pair_scores set status='seen',updated_at=now() where scope_id=p_scope and person_a=p.person_a and person_b=p.person_b and status='new';
    return null;
  end if;
  if p.status='accepted' then select id into mid from public.matches where scope_id=p_scope and person_a=p.person_a and person_b=p.person_b; return mid; end if;
  if p.status not in ('new','seen') then raise exception 'Pair is not ready for review'; end if;
  if p_action='skip' then
    select array_agg(distinct l.matching_fingerprint order by l.matching_fingerprint) into fps
      from public.match_scores ms join public.entry_labels l on l.entry_version_id in (ms.dream_version_id,ms.give_version_id)
      where ms.id in (p.best_ab_score_id,p.best_ba_score_id);
    update public.pair_scores set status='skipped',skipped_at_score=headline_score,skipped_fingerprints=fps,
      skipped_version_ids=(select array_agg(distinct v) from public.match_scores ms cross join lateral unnest(array[ms.dream_version_id,ms.give_version_id]) v where ms.id in (p.best_ab_score_id,p.best_ba_score_id)),
      updated_at=now() where scope_id=p_scope and person_a=p.person_a and person_b=p.person_b;
    return null;
  elsif p_action<>'accept' then raise exception 'Unknown pair action'; end if;
  select * into s from public.match_scores where id=case when p.best_ab>=p.best_ba then p.best_ab_score_id else p.best_ba_score_id end and status='current' for update;
  if not found then raise exception 'Score is no longer current'; end if;
  if coalesce((s.prescore_parts->>'mirror')::boolean,false) then
    raise exception 'Shared-goal suggestions require a contribution before acceptance'; end if;
  if not exists(select 1 from public.entries where current_version_id=s.dream_version_id and state='active' and scope_id=p_scope) then raise exception 'Dream is no longer active'; end if;
  select * into give_entry from public.entries where current_version_id=s.give_version_id and state='active' and scope_id=p_scope and side='give' for update;
  if not found then raise exception 'Contribution is no longer active'; end if;
  select capacity_n into cap from public.entry_labels where entry_version_id=s.give_version_id;
  if cap is not null and give_entry.capacity_used>=cap then raise exception 'Contribution capacity reached'; end if;
  insert into public.matches(scope_id,person_a,person_b,matched_dream_version_id,matched_give_version_id,accepted_by_organizer_id)
    values(p_scope,p.person_a,p.person_b,s.dream_version_id,s.give_version_id,p_actor) returning id into mid;
  update public.pair_scores set status='accepted',updated_at=now() where scope_id=p_scope and person_a=p.person_a and person_b=p.person_b;
  perform public.enqueue_scoring('recompute_pairs',null,p_scope,'pair accepted');
  return mid;
end $$;

create or replace function public.respond_to_match(p_actor uuid,p_match uuid,p_accept boolean)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare m matches; sc uuid; g entries; cap int;
begin
  if auth.role()<>'service_role' or p_actor is null or p_accept is null then raise exception 'Access denied'; end if;
  select scope_id into sc from matches where id=p_match;
  -- Same lock order as organizer acceptance, entry edits and pair aggregation.
  perform pg_advisory_xact_lock(hashtextextended(sc::text,42));
  select * into m from matches where id=p_match for update;
  if m.id is null or p_actor not in (m.person_a,m.person_b) or m.anonymized_at is not null or m.blocked_by is not null
    then raise exception 'Access denied'; end if;
  if (select count(*) from scope_memberships where person_id in(m.person_a,m.person_b) and scope_id=m.scope_id and left_at is null)<>2
    then raise exception 'Access denied'; end if;
  -- A pass is terminal, including retries of a previously successful yes.
  if p_accept and (m.declined_by_a_at is not null or m.declined_by_b_at is not null) then return; end if;
  if not p_accept then
    update matches set unlocked_at=null,
      declined_by_a_at=case when p_actor=person_a then coalesce(declined_by_a_at,now()) else declined_by_a_at end,
      declined_by_b_at=case when p_actor=person_b then coalesce(declined_by_b_at,now()) else declined_by_b_at end where id=p_match;
    return;
  end if;
  update matches set
    accepted_by_a_at=case when p_actor=person_a then coalesce(accepted_by_a_at,now()) else accepted_by_a_at end,
    accepted_by_b_at=case when p_actor=person_b then coalesce(accepted_by_b_at,now()) else accepted_by_b_at end
    where id=p_match returning * into m;
  if m.accepted_by_a_at is not null and m.accepted_by_b_at is not null and m.unlocked_at is null then
    select e.* into g from entries e join entry_versions v on v.entry_id=e.id
      where v.id=m.matched_give_version_id for update of e;
    if g.id is null or g.state='deleted' then raise exception 'Contribution is no longer active'; end if;
    if m.capacity_counted_at is null then
      select capacity_n into cap from entry_labels where entry_version_id=m.matched_give_version_id;
      if cap is not null and g.capacity_used>=cap then raise exception 'Contribution capacity reached'; end if;
      update entries set capacity_used=capacity_used+1,
        state=case when cap is not null and capacity_used+1>=cap then 'paused' else state end,updated_at=now() where id=g.id;
    end if;
    update matches set unlocked_at=now(),capacity_counted_at=coalesce(capacity_counted_at,now()) where id=p_match;
    perform enqueue_scoring('recompute_pairs',null,m.scope_id,'introduction unlocked');
  end if;
end $$;

-- Both the inline accept path and existing intro retry interface claim work
-- here. No provider invocation is made by this migration.
create function public.claim_pending_intros(p_scope uuid,p_match uuid default null) returns table(id uuid)
language plpgsql security definer set search_path=public,pg_temp as $$
declare retry_at timestamptz;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  -- A retry can arrive while an earlier provider call still holds its lease.
  -- Retain a delayed scope job instead of silently losing that introduction.
  select min(x.intro_claimed_at+interval '10 minutes') into retry_at from matches x
    where x.scope_id=p_scope and x.intro_text is null and x.anonymized_at is null
      and x.blocked_by is null and x.declined_by_a_at is null and x.declined_by_b_at is null
      and x.intro_claimed_at>now()-interval '10 minutes';
  if retry_at is not null then
    perform enqueue_scoring('recompute_pairs',null,p_scope,'intro lease retry',
      greatest(1,ceil(extract(epoch from retry_at-now()))::int+1));
  end if;
  return query update matches m set intro_claimed_at=now() where m.id in (
    select x.id from matches x where x.scope_id=p_scope and (p_match is null or x.id=p_match)
      and x.intro_text is null and x.anonymized_at is null
      and x.declined_by_a_at is null and x.declined_by_b_at is null and x.blocked_by is null
      and (x.intro_claimed_at is null or x.intro_claimed_at<now()-interval '10 minutes')
    order by x.created_at limit 20 for update skip locked
  ) returning m.id;
  if exists(select 1 from matches x where x.scope_id=p_scope and x.intro_text is null
      and x.anonymized_at is null and x.blocked_by is null
      and x.declined_by_a_at is null and x.declined_by_b_at is null
      and (x.intro_claimed_at is null or x.intro_claimed_at<now()-interval '10 minutes')) then
    perform enqueue_scoring('recompute_pairs',null,p_scope,'remaining introductions',1);
  end if;
end $$;

-- A server-only projection is shared by the list and detail adapters. Never
-- return hidden contact data or the counterpart's entry before mutual yes.
create function public.attendee_intro_matches(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if auth.role()<>'service_role' or p_actor is null then raise exception 'Access denied'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',m.id,'eventId',ev.legacy_id,'personId',p.id,
      'name',case when m.unlocked_at is not null then concat_ws(' ',p.first_name,nullif(p.last_name,'')) else p.first_name end,
      'mine',case when de.person_id=p_actor then dv.accepted_text else gv.accepted_text end,
      'theirs',case when m.unlocked_at is null then '' when de.person_id=p_actor then gv.accepted_text else dv.accepted_text end,
      'direction',case when de.person_id=p_actor then 'help-you' else 'help-other' end,
      'explanation',coalesce(m.intro_text,ms.reason,''),'createdAt',m.created_at,
      'accepted',case when m.person_a=p_actor then m.accepted_by_a_at is not null else m.accepted_by_b_at is not null end,
      'declined',case when m.person_a=p_actor then m.declined_by_a_at is not null else m.declined_by_b_at is not null end,
      'unlocked',m.unlocked_at is not null,'email',case when m.unlocked_at is not null then p.email else null end,
      'links',case when m.unlocked_at is not null then coalesce((
        select jsonb_object_agg(k.key,k.value) from jsonb_each_text(
          coalesce(sm.profile_settings#>'{profile,links}','{}'::jsonb) ||
          jsonb_build_object('linkedin',sm.profile_settings#>>'{profile,linkedin}')
        ) k where k.key in ('linkedin','instagram','website','youtube')
          and sm.profile_settings#>array['profile','visibility',k.key]='true'::jsonb
          and nullif(trim(k.value),'') is not null
      ),'{}'::jsonb) else '{}'::jsonb end,
      'host',coalesce(nullif(ev.presentation->>'host',''),nullif(concat_ws(' ',host.first_name,host.last_name),''),s.name),
      'score',coalesce(ps.headline_score,0)
    ) order by m.created_at desc)
    from matches m
    join scope_memberships own on own.scope_id=m.scope_id and own.person_id=p_actor and own.left_at is null
    join people p on p.id=case when m.person_a=p_actor then m.person_b else m.person_a end
    join scope_memberships sm on sm.scope_id=m.scope_id and sm.person_id=p.id and sm.left_at is null
    join entry_versions dv on dv.id=m.matched_dream_version_id join entries de on de.id=dv.entry_id
    join entry_versions gv on gv.id=m.matched_give_version_id
    join scopes s on s.id=m.scope_id join events ev on ev.id=s.event_id
    left join people host on host.id=ev.owner_id
    left join pair_scores ps on ps.scope_id=m.scope_id and ps.person_a=m.person_a and ps.person_b=m.person_b
    left join lateral (select reason from match_scores where dream_version_id=dv.id and give_version_id=gv.id order by scored_at desc limit 1) ms on true
    where p_actor in(m.person_a,m.person_b) and m.anonymized_at is null and m.blocked_by is null
      and (case when p_actor=m.person_a then m.declined_by_b_at is null else m.declined_by_a_at is null end
        or case when p_actor=m.person_a then m.declined_by_a_at is not null else m.declined_by_b_at is not null end)
  ),'[]'::jsonb);
end $$;

revoke all on function public.claim_pending_intros(uuid,uuid),public.attendee_intro_matches(uuid) from public,anon,authenticated;
grant execute on function public.claim_pending_intros(uuid,uuid),public.attendee_intro_matches(uuid) to service_role;
revoke all on function public.pair_action(uuid,uuid,uuid,uuid,text),public.respond_to_match(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.pair_action(uuid,uuid,uuid,uuid,text),public.respond_to_match(uuid,uuid,boolean) to service_role;

-- Keep all existing messaging commands unchanged and owner-only in the private
-- schema. Only the public inbox projection is replaced with consent-safe data.
alter function public.communicate(uuid,text,jsonb) set schema dream_private;
revoke all on function dream_private.communicate(uuid,text,jsonb) from public,anon,authenticated,service_role;
create function public.communicate(p_actor uuid,p_action text,p_payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.role()<>'service_role' or p_actor is null then raise exception 'Access denied'; end if;
  if p_action<>'inbox' then
    return dream_private.communicate(p_actor,p_action,p_payload);
  end if;
  return jsonb_build_object('threads',coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',m.id,'personId',p.id,
      'name',case when m.unlocked_at is not null and m.blocked_by is null
          and m.declined_by_a_at is null and m.declined_by_b_at is null
        then concat_ws(' ',p.first_name,p.last_name) else p.first_name end,
      'eventId',ev.legacy_id,'eventName',s.name,
      'reason',coalesce(m.intro_text,'Your organizer suggested this introduction.'),
      'accepted',case when m.person_a=p_actor then m.accepted_by_a_at is not null else m.accepted_by_b_at is not null end,
      'unlocked',m.unlocked_at is not null and m.blocked_by is null
        and m.declined_by_a_at is null and m.declined_by_b_at is null,
      'blocked',m.blocked_by is not null,
      'declined',case when m.person_a=p_actor then m.declined_by_a_at is not null else m.declined_by_b_at is not null end,
      'status',case
        when (case when m.person_a=p_actor then m.declined_by_a_at is not null else m.declined_by_b_at is not null end) then 'You passed'
        when m.unlocked_at is not null and m.blocked_by is null then 'Introduced'
        else 'Waiting for your yes' end,
      'messages',case when m.unlocked_at is not null and m.blocked_by is null
          and m.declined_by_a_at is null and m.declined_by_b_at is null then
        coalesce((select jsonb_agg(to_jsonb(x) order by x."at",x.id) from
          (select cm.id,case when cm.sender_id=p_actor then 'me' else 'them' end as "from",cm.body as text,cm.created_at as "at"
           from conversation_messages cm where cm.match_id=m.id order by cm.created_at desc,cm.id desc limit 200) x),'[]'::jsonb)
        else '[]'::jsonb end,
      'notifications',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'kind',n.kind,'status',n.status,'failure',n.failure))
        from notification_outbox n where n.match_id=m.id and n.person_id=p_actor),'[]'::jsonb)
    ) order by m.created_at desc)
    from matches m join people p on p.id=case when m.person_a=p_actor then m.person_b else m.person_a end
    join scopes s on s.id=m.scope_id left join events ev on ev.id=s.event_id
    where p_actor in(m.person_a,m.person_b) and m.anonymized_at is null
      and exists(select 1 from scope_memberships sm where sm.scope_id=m.scope_id and sm.person_id=p_actor and sm.left_at is null)
      and exists(select 1 from scope_memberships sm where sm.scope_id=m.scope_id and sm.person_id=p.id and sm.left_at is null)
      and (case when p_actor=m.person_a then m.declined_by_b_at is null else m.declined_by_a_at is null end
        or case when p_actor=m.person_a then m.declined_by_a_at is not null else m.declined_by_b_at is not null end)
  ),'[]'::jsonb),'preferences',coalesce((
    select jsonb_build_object('introductions',email_introductions,'messages',email_messages)
    from notification_preferences where person_id=p_actor),'{"introductions":false,"messages":false}'::jsonb));
end $$;
revoke all on function public.communicate(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.communicate(uuid,text,jsonb) to service_role;

drop policy if exists matches_read on public.matches;
create policy matches_read on public.matches for select to authenticated using(
  public.manages_scope(scope_id)
  or (public.belongs_to_scope(scope_id) and public.current_person_id() in(person_a,person_b)
    and anonymized_at is null and blocked_by is null
    and (case when public.current_person_id()=person_a then declined_by_b_at is null else declined_by_a_at is null end
      or case when public.current_person_id()=person_a then declined_by_a_at is not null else declined_by_b_at is not null end))
);
notify pgrst,'reload schema';
