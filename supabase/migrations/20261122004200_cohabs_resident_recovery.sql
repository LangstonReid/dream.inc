create table public.cohabs_resident_recovery_passes (
  scope_id uuid primary key references public.scopes(id),
  started_at timestamptz not null default now(),
  closed_at timestamptz,
  cap_cents integer not null default 15 check(cap_cents=15)
);
alter table public.cohabs_resident_recovery_passes enable row level security;
revoke all on public.cohabs_resident_recovery_passes from public,anon,authenticated;
grant select,insert,update on public.cohabs_resident_recovery_passes to service_role;

create or replace function dream_private.guard_cohabs_demo_spend() returns trigger
language plpgsql security definer set search_path='' as $$
declare old_pass public.cohabs_demo_passes; recovery public.cohabs_resident_recovery_passes;
  committed numeric; since timestamptz; cap integer;
begin
  if not new.reservation then return new; end if;
  select * into old_pass from public.cohabs_demo_passes where scope_id=new.scope_id for update;
  if old_pass.scope_id is null then return new; end if;
  if old_pass.cap_cents=60 and old_pass.closed_at is not null then
    select * into recovery from public.cohabs_resident_recovery_passes where scope_id=new.scope_id for update;
  end if;
  if recovery.scope_id is not null and recovery.closed_at is null then
    since:=recovery.started_at; cap:=recovery.cap_cents;
  elsif old_pass.closed_at is null then
    since:=old_pass.started_at; cap:=old_pass.cap_cents;
  elsif old_pass.cap_cents=20 and new.kind='why' then return new;
  else raise exception 'budget: Cohabs demo pass is closed';
  end if;
  if new.kind not in ('label','embed','score') then
    raise exception 'budget: Cohabs demo pass does not authorize this request';
  end if;
  select coalesce(sum(l.cents),0) into committed
  from public.ai_spend_ledger l left join public.ai_spend_resolutions r on r.reservation_id=l.id
  where l.scope_id=new.scope_id and ((not l.reservation and l.created_at>=since)
    or (l.reservation and r.reservation_id is null));
  if new.cents is null or new.cents<=0 or committed+new.cents>cap then
    raise exception 'budget: Cohabs demo pass cap';
  end if;
  return new;
end $$;

update public.events
set presentation=presentation||jsonb_build_object('dateLabel','Sample event','logoText','FR')
where id='625f6eb5-3e49-413d-8647-afd9a478ab03' and name='Demo: Full Room';
update public.events
set presentation=presentation||jsonb_build_object('logoText','LA')
where id='3117bbca-0cdb-485e-9cae-dc6e1743338c' and token='real-pod-pizza-dinner';
notify pgrst,'reload schema';
