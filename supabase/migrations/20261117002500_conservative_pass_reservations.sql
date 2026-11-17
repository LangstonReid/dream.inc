-- Include every unresolved organization reservation in the pass cap, even
-- reservations whose uncertain outcome predates the original pass baseline.
-- Never discard an orphaned reservation to manufacture additional headroom.
create or replace function public.reserve_spend(p_scope uuid,p_kind text,p_model text,p_cents numeric) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare org uuid; pass qa_paid_passes; spent numeric; total numeric;
begin
 if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
 select organization_id into org from scopes where id=p_scope;
 perform 1 from organizations where id=org for update;
 select * into pass from qa_paid_passes where scope_id=p_scope and closed_at is null;
 if exists(select 1 from qa_paid_passes where scope_id=p_scope) then
  if pass.id is null then raise exception 'budget: no authorized QA pass'; end if;
  select coalesce(sum(l.cents),0) into spent from ai_spend_ledger l
   left join ai_spend_resolutions r on r.reservation_id=l.id
   where l.organization_id=org and
    ((not l.reservation and l.created_at>=pass.started_at) or
     (l.reservation and r.reservation_id is null));
  select coalesce(sum(l.cents),0) into total from ai_spend_ledger l
   left join ai_spend_resolutions r on r.reservation_id=l.id
   where l.organization_id=org and (not l.reservation or r.reservation_id is null);
  if spent+p_cents>pass.cap_cents or total+p_cents>300 then raise exception 'budget'; end if;
 end if;
 return reserve_spend_before_mvp(p_scope,p_kind,p_model,p_cents);
end $$;
