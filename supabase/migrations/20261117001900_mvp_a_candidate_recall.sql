-- Workstream A only. Compatibility is a weight, never a hard gate.
create or replace function public.candidate_gives(p_dream_version_id uuid,p_k int default 15)
returns table(give_version_id uuid,give_person_id uuid,prescore int,parts jsonb)
language sql stable set search_path='' as $$
 with dream as (
  select v.id,e.scope_id,e.person_id,l.*,emb.embedding,emb.embedding_space
  from public.entry_versions v join public.entries e on e.current_version_id=v.id
  join public.entry_labels l on l.entry_version_id=v.id
  join public.entry_embeddings emb on emb.entry_version_id=v.id and emb.kind='counterpart'
  where v.id=p_dream_version_id and e.side='dream' and e.state='active'
 ), eligible as (
  select g.current_version_id,g.person_id,d.urgency,gl.proof_strength,g.capacity_used,gl.capacity_n,
   coalesce(a.weight,0)*coalesce(m.weight,0)*25 as fit,
   public.jaccard(d.who_tags,gl.provider_tags)*25+case when d.entities && gl.entities then 10 else 0 end as who,
   public.jaccard(d.self_tags||d.stage_tags,gl.who_for_tags||gl.stage_tags)*15 as context,
   public.jaccard(d.domain_tags,gl.domain_tags)*15 as domain,
   public.jaccard(d.tags_raw,gl.tags_raw)*7.5 as raw_tags,
   greatest(0,least(20,((1-(d.embedding operator(extensions.<=>) de.embedding))-.6)/.35*20)) as semantic,
   1-(d.embedding operator(extensions.<=>) de.embedding) as cosine,
   g.side='dream' as mirror
  from dream d
  join public.entries g on g.scope_id=d.scope_id and g.person_id<>d.person_id and g.state='active'
  join public.entry_labels gl on gl.entry_version_id=g.current_version_id
  left join public.category_adjacency a on a.dream_category=d.category and a.give_category=gl.category and a.counter_side=g.side
  left join public.modality_compat m on m.dream_modality=d.modality and m.give_modality=gl.modality
  join public.entry_embeddings de on de.entry_version_id=g.current_version_id and de.kind='counterpart' and de.embedding_space=d.embedding_space
  where (gl.capacity_n is null or g.capacity_used<gl.capacity_n)
   and ((d.remote_ok and gl.remote_ok) or
    (nullif(d.geo->>'region','') is not null and d.geo->>'region'=gl.geo->>'region'))
 ), calculated as (
  select e.*,greatest(0,least(100,round((fit+who+context+domain+raw_tags+semantic)*
   case proof_strength when 0 then .7 when 1 then .85 when 2 then 1 when 3 then 1.05 else 1 end+
   case when urgency='this_month' and (capacity_n is null or capacity_used<capacity_n) then 5 else 0 end)))::int score
  from eligible e
 )
 select current_version_id,person_id,score,jsonb_build_object(
  'fit',fit,'who',who,'context',context,'domain',domain,'raw_tags',raw_tags,
  'semantic',semantic,'cosine',cosine,'semantic_override',cosine>=.78,'mirror',mirror)
 from calculated order by score desc,current_version_id limit greatest(0,least(coalesce(p_k,15),15))
$$;

-- Durable atomic pass budget, including unresolved reservations, across workers.
create table public.qa_paid_passes(
 id uuid primary key default gen_random_uuid(),
 scope_id uuid not null references public.scopes(id),
 campaign text not null,
 pass_number int not null check(pass_number between 1 and 2),
 started_at timestamptz not null default now(),
 closed_at timestamptz,
 cap_cents numeric not null default 40 check(cap_cents>0 and cap_cents<=40),
 unique(scope_id,campaign,pass_number)
);
create unique index qa_paid_pass_open on public.qa_paid_passes(scope_id) where closed_at is null;
alter table public.qa_paid_passes enable row level security;
revoke all on public.qa_paid_passes from public,anon,authenticated;
grant select,insert,update on public.qa_paid_passes to service_role;
alter function public.reserve_spend(uuid,text,text,numeric) rename to reserve_spend_before_mvp;
revoke all on function public.reserve_spend_before_mvp(uuid,text,text,numeric) from public,anon,authenticated,service_role;
create function public.reserve_spend(p_scope uuid,p_kind text,p_model text,p_cents numeric) returns uuid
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
   where l.organization_id=org and l.created_at>=pass.started_at
    and (not l.reservation or r.reservation_id is null);
  select coalesce(sum(l.cents),0) into total from ai_spend_ledger l
   left join ai_spend_resolutions r on r.reservation_id=l.id
   where l.organization_id=org and (not l.reservation or r.reservation_id is null);
  if spent+p_cents>pass.cap_cents or total+p_cents>300 then raise exception 'budget'; end if;
 end if;
 return reserve_spend_before_mvp(p_scope,p_kind,p_model,p_cents);
end $$;
revoke all on function public.reserve_spend(uuid,text,text,numeric) from public,anon,authenticated;
grant execute on function public.reserve_spend(uuid,text,text,numeric) to service_role;
notify pgrst,'reload schema';
