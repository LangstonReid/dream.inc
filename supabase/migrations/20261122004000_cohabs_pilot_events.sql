do $cohabs$
declare
  live_scope constant uuid := 'abdea111-90e6-4cdf-871a-88ecd67d39b7';
  full_scope constant uuid := '3f94f17b-9a6b-44b0-a00a-501b710477a6';
  archive_scopes constant uuid[] := array['23340cda-344b-46b5-a6c4-f07a28b33dac',
    '6a46bae6-f99c-4ae2-a6c2-3fece8e824d9','c3324f29-29fd-4c78-92f5-e79087e61b0a',
    '3db380e4-ae94-4c12-a344-9a3a5c20f921']::uuid[];
  full_org uuid;
begin
  -- Fresh and unrelated databases do not contain the hosted pilot fixtures.
  if not exists(select 1 from public.scopes where id in(live_scope,full_scope) or id=any(archive_scopes)) then
    return;
  end if;
  if not exists(select 1 from public.scopes s join public.events e on e.id=s.event_id
    where s.id=live_scope and e.token='real-pod-pizza-dinner' and e.name='Real PoD Pizza Dinner')
    or (select count(*) from public.scope_memberships where scope_id=live_scope
      and onboarding_completed_at is not null and left_at is null)<>2
    or exists(select 1 from public.matches where scope_id in(live_scope,full_scope)) then
    raise exception 'Live pilot event identity or unaccepted state changed';
  end if;
  select s.organization_id into strict full_org from public.scopes s join public.events e on e.id=s.event_id
    where s.id=full_scope and s.labels->>'fixture'='pizza-dinner-party-qa-v1'
      and e.legacy_id='pizza-dinner-party-qa' and e.name='Pizza Dinner Party QA'
      and e.digest_timezone is null and s.matching_paused;
  if (select count(*) from public.events where organization_id=full_org)<>1
    or (select count(*) from public.scope_memberships m join public.people p on p.id=m.person_id
      where m.scope_id=full_scope and m.role='attendee' and m.left_at is null
        and m.onboarding_completed_at is not null and p.auth_user_id is null
        and p.email like 'pizza-dinner-%@example.invalid')<>22
    or (select count(*) from public.scope_memberships where scope_id=full_scope
      and role='attendee' and left_at is null)<>22
    or exists(select 1 from public.scoring_jobs where scope_id=full_scope)
    or exists(select 1 from public.ai_spend_ledger where scope_id=full_scope)
    or (select count(*) from public.scopes s join public.events e on e.id=s.event_id
      where s.id=any(archive_scopes) and e.archived_at is null and e.name in
        ('Founder dinner QA','Dream QA connections','Loft Party','Organizer signup check 5dtqw5'))<>4 then
    raise exception 'Full-room or archive fixture preflight failed';
  end if;

  update public.events e set name=v.name,
    presentation=e.presentation||jsonb_build_object('name',v.name),
    active=true,registration_closed=case when s.id=full_scope then true else e.registration_closed end,updated_at=now()
    from public.scopes s join (values(live_scope,'Demo: Live Accounts'),(full_scope,'Demo: Full Room')) v(id,name)
      on v.id=s.id where e.id=s.event_id;
  update public.scopes set name='Demo: Live Accounts',matching_min_members=2 where id=live_scope;
  -- Keep the real trial in its shared organization; do not rename that
  -- organization or its unrelated organization scope.
  update public.organizations set name='Demo: Full Room',ai_budget_cents=100 where id=full_org;
  update public.scopes set name='Demo: Full Room',active=true where id=full_scope;
  update public.events e set archived_at=now(),updated_at=now()
    from public.scopes s where s.id=any(archive_scopes) and e.id=s.event_id;
  update public.scopes set matching_paused=true where id=any(archive_scopes);
  -- Live Accounts already has labels, embeddings and scores. Do not relabel
  -- real attendees or open a paid pass merely to refresh identical inputs.
  insert into public.cohabs_demo_passes(scope_id,cap_cents,closed_at)
    values (live_scope,20,now()),(full_scope,60,now());
end $cohabs$;
