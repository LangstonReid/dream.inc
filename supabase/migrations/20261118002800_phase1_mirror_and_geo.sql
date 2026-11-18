-- Phase 1 only. No relabeling, rescoring, seeding, spend or history changes.
-- Matching code is deployed together with 027's durable batch recovery.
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
  select g.current_version_id,g.person_id,g.side,d.urgency,gl.proof_strength,g.capacity_used,gl.capacity_n,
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
   -- A mirror needs its own positive, directed, explicit Dream-side edge.
   -- Neither a Give-side edge nor even cosine=1 can bypass this condition.
   and (g.side='give' or (g.side='dream' and a.counter_side='dream' and a.weight>0))
   -- A local constraint matters only if both regions are actually known.
   and ((d.remote_ok and gl.remote_ok)
     or nullif(btrim(d.geo->>'region'),'') is null
     or nullif(btrim(gl.geo->>'region'),'') is null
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
 from calculated order by score desc,current_version_id limit greatest(0,least(coalesce(p_k,15),15))
$$;
notify pgrst,'reload schema';
