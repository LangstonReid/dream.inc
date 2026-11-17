-- Append-only audit: reservations are closed by a separate immutable resolution,
-- never by deleting or zeroing the original estimate.
alter table public.ai_spend_ledger add column reservation_id uuid unique references public.ai_spend_ledger(id);
alter table public.ai_spend_ledger add column tokens_cached int not null default 0 check(tokens_cached>=0 and tokens_cached<=tokens_in);
create table public.ai_spend_resolutions(
 reservation_id uuid primary key references public.ai_spend_ledger(id),
 outcome text not null check(outcome in ('settled','rejected')),
 created_at timestamptz not null default now()
);
alter table public.ai_spend_resolutions enable row level security;
revoke all on public.ai_spend_resolutions from public,anon,authenticated;
grant select,insert on public.ai_spend_resolutions to service_role;
create trigger immutable_resolutions before update or delete on public.ai_spend_resolutions
 for each row execute function public.reject_history_change();
create view public.matching_budget_totals as
 select l.organization_id,coalesce(sum(l.cents) filter(where not l.reservation),0) actual_cents,
   coalesce(sum(l.cents) filter(where l.reservation and r.reservation_id is null),0) reserved_cents
 from public.ai_spend_ledger l left join public.ai_spend_resolutions r on r.reservation_id=l.id
 where (not l.reservation and l.created_at>=date_trunc('month',now()))
    or (l.reservation and r.reservation_id is null)
 group by l.organization_id;
revoke all on public.matching_budget_totals from public,anon,authenticated;
grant select on public.matching_budget_totals to service_role;

create or replace function public.reserve_spend(p_scope uuid,p_kind text,p_model text,p_cents numeric) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare org uuid; budget int; spent numeric; rid uuid;
begin
 if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
 select organization_id into org from scopes where id=p_scope;
 if org is null then raise exception 'A funded organization is required'; end if;
 select ai_budget_cents into budget from organizations where id=org for update;
 select coalesce(actual_cents+reserved_cents,0) into spent from matching_budget_totals where organization_id=org;
 if p_cents is null or p_cents<=0 or coalesce(spent,0)+p_cents>budget then raise exception 'budget'; end if;
 insert into ai_spend_ledger(scope_id,organization_id,kind,model,cents,reservation)
 values(p_scope,org,p_kind,p_model,p_cents,true) returning id into rid;
 return rid;
end $$;

create function public.settle_spend(p_reservation uuid,p_tokens_in int,p_tokens_out int,p_cached_tokens int default 0)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare r ai_spend_ledger; actual ai_spend_ledger; price_in numeric; price_out numeric; price_cached numeric; cost numeric; aid uuid;
begin
 if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
 select * into r from ai_spend_ledger where id=p_reservation and reservation;
 if r.id is null then raise exception 'Unknown reservation'; end if;
 perform 1 from organizations where id=r.organization_id for update;
 select * into actual from ai_spend_ledger where reservation_id=r.id;
 if actual.id is not null then
   if actual.tokens_in<>p_tokens_in or actual.tokens_out<>p_tokens_out or actual.tokens_cached<>p_cached_tokens then raise exception 'Settlement differs from original usage'; end if;
   return actual.id;
 end if;
 if exists(select 1 from ai_spend_resolutions where reservation_id=r.id) then raise exception 'Reservation already closed'; end if;
 if p_tokens_in is null or p_tokens_out is null or p_cached_tokens is null
   or least(p_tokens_in,p_tokens_out,p_cached_tokens)<0 or p_cached_tokens>p_tokens_in
   then raise exception 'Invalid usage'; end if;
 case r.model
  when 'gpt-5-mini-2025-08-07' then price_in:=.25; price_out:=2; price_cached:=.025;
  when 'gpt-5-nano-2025-08-07' then price_in:=.05; price_out:=.4; price_cached:=.005;
  when 'text-embedding-3-small' then price_in:=.02; price_out:=0; price_cached:=.02;
  else raise exception 'Unapproved model';
 end case;
 cost:=((p_tokens_in-p_cached_tokens)*price_in+p_cached_tokens*price_cached+p_tokens_out*price_out)/10000;
 insert into ai_spend_ledger(scope_id,organization_id,kind,model,tokens_in,tokens_out,tokens_cached,cents,reservation,reservation_id)
 values(r.scope_id,r.organization_id,r.kind,r.model,p_tokens_in,p_tokens_out,p_cached_tokens,cost,false,r.id) returning id into aid;
 insert into ai_spend_resolutions(reservation_id,outcome) values(r.id,'settled');
 return aid;
end $$;
create function public.release_spend(p_reservation uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare org uuid;
begin
 if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
 select organization_id into org from ai_spend_ledger where id=p_reservation and reservation;
 if org is null then raise exception 'Unknown reservation'; end if;
 perform 1 from organizations where id=org for update;
 insert into ai_spend_resolutions(reservation_id,outcome) values(p_reservation,'rejected') on conflict do nothing;
end $$;
create or replace function public.matching_admin_metrics() returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
 select matching_admin_metrics_base()||jsonb_build_object(
  'monthly_spend',coalesce((select jsonb_agg(jsonb_build_object('organization_id',organization_id,
    'cents',actual_cents+reserved_cents)) from matching_budget_totals),'[]'::jsonb),
  'monthly_spend_by_organization',coalesce((select jsonb_agg(jsonb_build_object(
    'organization_id',o.id,'name',o.name,'budget_cents',o.ai_budget_cents,
    'actual_cents',coalesce(b.actual_cents,0),'open_reservation_cents',coalesce(b.reserved_cents,0),
    'spent_cents',coalesce(b.actual_cents+b.reserved_cents,0),
    'remaining_cents',greatest(0,o.ai_budget_cents-coalesce(b.actual_cents+b.reserved_cents,0))))
    from organizations o left join matching_budget_totals b on b.organization_id=o.id),'[]'::jsonb))
$$;
revoke all on function public.settle_spend(uuid,int,int,int),public.release_spend(uuid) from public,anon,authenticated;
grant execute on function public.settle_spend(uuid,int,int,int),public.release_spend(uuid) to service_role;
notify pgrst,'reload schema';
