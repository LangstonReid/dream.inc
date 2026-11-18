-- Owner-authorized free correction. No provider calls, ledger mutation or
-- deletion. Legacy dimensions remain on their recorded 0..100 scale.
alter table public.match_scores add column provider_total int check(provider_total between 0 and 100);
comment on column public.match_scores.provider_total is
 'Original provider total, audit only. Never use for ranking. Legacy archived rows retain their recorded llm_score.';
update public.match_scores set provider_total=llm_score where llm_score is not null;

create function public.score_total_from_dims(p_dims jsonb) returns int
language plpgsql immutable set search_path='' as $$
declare k text; total numeric:=0;
begin
 if p_dims is null or jsonb_typeof(p_dims)<>'object' then raise exception 'Missing score dimensions'; end if;
 foreach k in array array['direct','indirect','velocity','context','actionability'] loop
  if jsonb_typeof(p_dims->k) is distinct from 'number'
    or (p_dims->>k)::numeric not between 0 and 100 then raise exception 'Invalid score dimensions'; end if;
  total:=total+(p_dims->>k)::numeric;
 end loop;
 -- Exact authorized formula, including legacy values above10. No rescaling.
 return greatest(0,least(100,round(total*2)))::int;
end $$;

create function public.enforce_derived_match_score() returns trigger
language plpgsql set search_path='' as $$
begin
 if TG_OP='UPDATE' and old.provider_total is not null
    and new.provider_total is distinct from old.provider_total then
  raise exception 'Original provider total is immutable';
 end if;
 if TG_OP='INSERT' or new.reason is distinct from old.reason then
  new.reason:=replace(new.reason,chr(8212),'-');
 end if;
 if new.status='current' and new.llm_score is not null then
  new.provider_total:=coalesce(new.provider_total,new.llm_score);
  new.llm_score:=public.score_total_from_dims(new.dims);
 end if;
 return new;
end $$;
create trigger derived_match_score before insert or update on public.match_scores
 for each row execute function public.enforce_derived_match_score();

update public.match_scores set llm_score=public.score_total_from_dims(dims),
 reason=replace(reason,chr(8212),'-')
 where status='current' and llm_score is not null;

-- Preserve the original provider audit value when save_entry clones a cache
-- tuple onto a cosmetic text version. Fail closed if the expected definition
-- differs; do not guess lineage from coincidentally identical dimensions.
do $$
declare source text; needle text:='prescore_parts,llm_score,dims,reason,scorer_version';
begin
 select pg_get_functiondef(p.oid) into strict source from pg_proc p
 join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='save_entry';
 if (length(source)-length(replace(source,needle,'')))/length(needle)<>2 then
  raise exception 'Unexpected save_entry cache projection';
 end if;
 execute replace(source,needle,needle||',provider_total');
end $$;

insert into public.modality_compat(dream_modality,give_modality,weight)
 values('work','conversation',.7),('conversation','work',.7)
 on conflict(dream_modality,give_modality) do update set weight=excluded.weight;

create function public.candidate_scope_limit(p_scope uuid) returns int
language sql stable set search_path='' as $$
 select case when count(*)<100 then 30 else 15 end
 from public.scope_memberships where scope_id=p_scope and left_at is null and onboarding_completed_at is not null
$$;
revoke all on function public.candidate_scope_limit(uuid) from public,anon,authenticated;
grant execute on function public.candidate_scope_limit(uuid) to service_role;

-- p_k is retained solely for existing RPC callers. The room policy, not an
-- obsolete caller's literal15, determines K in every path.
create or replace function public.candidate_gives(p_dream_version_id uuid,p_k int default null)
returns table(give_version_id uuid,give_person_id uuid,prescore int,parts jsonb)
language sql stable set search_path='' as $$
 with dream as (
  select v.id,e.scope_id,e.person_id,l.*,emb.embedding,emb.embedding_space
  from public.entry_versions v join public.entries e on e.current_version_id=v.id
  join public.entry_labels l on l.entry_version_id=v.id
  join public.entry_embeddings emb on emb.entry_version_id=v.id and emb.kind='counterpart'
  where v.id=p_dream_version_id and e.side='dream' and e.state='active'
 ), eligible as (
  select g.current_version_id,g.person_id,g.side,d.urgency,gl.proof_strength,g.capacity_used,gl.capacity_n,
   coalesce(a.weight,0)*coalesce(m.weight,0)*25 as fit,
   public.jaccard(d.who_tags,gl.provider_tags)*25+case when d.entities && gl.entities then 10 else 0 end as who,
   public.jaccard(d.self_tags||d.stage_tags,gl.who_for_tags||gl.stage_tags)*15 as context,
   public.jaccard(d.domain_tags,gl.domain_tags)*15 as domain,
   public.jaccard(d.tags_raw,gl.tags_raw)*7.5 as raw_tags,
   greatest(0,least(20,((1-(d.embedding operator(extensions.<=>) de.embedding))-.6)/.35*20)) as semantic,
   1-(d.embedding operator(extensions.<=>) de.embedding) as cosine,g.side='dream' as mirror
  from dream d
  join public.entries g on g.scope_id=d.scope_id and g.person_id<>d.person_id and g.state='active'
  join public.entry_labels gl on gl.entry_version_id=g.current_version_id
  left join public.category_adjacency a on a.dream_category=d.category and a.give_category=gl.category and a.counter_side=g.side
  left join public.modality_compat m on m.dream_modality=d.modality and m.give_modality=gl.modality
  join public.entry_embeddings de on de.entry_version_id=g.current_version_id and de.kind='counterpart' and de.embedding_space=d.embedding_space
  where (gl.capacity_n is null or g.capacity_used<gl.capacity_n)
   and (g.side='give' or (g.side='dream' and a.counter_side='dream' and a.weight>0))
   and ((d.remote_ok and gl.remote_ok)
     or nullif(btrim(d.geo->>'region'),'') is null or nullif(btrim(gl.geo->>'region'),'') is null
     or btrim(d.geo->>'region')=btrim(gl.geo->>'region'))
 ), calculated as (
  select e.*,greatest(0,least(100,round((fit+who+context+domain+raw_tags+semantic)*
   case proof_strength when 0 then .7 when 1 then .85 when 2 then 1 when 3 then 1.05 else 1 end+
   case when urgency='this_month' and (capacity_n is null or capacity_used<capacity_n) then 5 else 0 end)))::int score
  from eligible e
 )
 select current_version_id,person_id,score,jsonb_build_object(
  'fit',fit,'who',who,'context',context,'domain',domain,'raw_tags',raw_tags,
  'semantic',semantic,'cosine',cosine,'semantic_override',not mirror and cosine>=.78,
  'mirror',mirror,'counter_side',side)
 from calculated order by score desc,current_version_id
 limit public.candidate_scope_limit((select scope_id from dream))
$$;

-- Rebuild only materialized pair rankings, not historical scores or contacts.
do $$
declare scope uuid;
begin
 for scope in select distinct scope_id from public.match_scores where status='current' loop
  perform public.recompute_scope_pairs(scope);
 end loop;
end $$;
notify pgrst,'reload schema';
