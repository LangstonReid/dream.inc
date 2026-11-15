create or replace function public.jaccard(a text[],b text[]) returns numeric
language sql immutable parallel safe set search_path='' as $$
  select case
    when coalesce(cardinality(a),0)=0 or coalesce(cardinality(b),0)=0 then 0
    when a=b and btrim(array_to_string(a,''))<>'' then 1
    else (
      with aa as (select distinct lower(btrim(x)) v from unnest(a) x where btrim(x)<>''),
        bb as (select distinct lower(btrim(x)) v from unnest(b) x where btrim(x)<>'')
      select coalesce((select count(*) from (select v from aa intersect select v from bb) i)::numeric /
        nullif((select count(*) from (select v from aa union select v from bb) u),0),0)
    ) end
$$;
create or replace function public.recompute_scope_pairs(p_scope uuid) returns void
language plpgsql set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_scope::text,42));
  with eligible as materialized (
    select s.*,d.person_id dp,g.person_id gp,coalesce(s.llm_score,s.prescore) val,
      dl.matching_fingerprint df,gl.matching_fingerprint gf
    from public.match_scores s
    join public.entries d on d.current_version_id=s.dream_version_id and d.state='active'
    join public.entries g on g.current_version_id=s.give_version_id and g.state='active'
    join public.entry_labels dl on dl.entry_version_id=d.current_version_id
    join public.entry_labels gl on gl.entry_version_id=g.current_version_id
    where s.scope_id=p_scope and s.status='current'
      and (gl.capacity_n is null or g.capacity_used<gl.capacity_n)
  ), best as (
    select distinct on (dp,gp) * from eligible order by dp,gp,val desc,scored_at desc,id
  ), pairs as (
    select least(dp,gp) a,greatest(dp,gp) b,
      coalesce(max(val) filter(where dp<gp),0) ab,coalesce(max(val) filter(where dp>gp),0) ba,
      (array_agg(id) filter(where dp<gp))[1] abid,(array_agg(id) filter(where dp>gp))[1] baid,
      array_agg(distinct f order by f) fp
    from best cross join lateral unnest(array[df,gf]) f
    group by least(dp,gp),greatest(dp,gp)
  ), ranked as (
    select *,ab>=50 and ba>=50 recip,
      greatest(ab,ba)+case when ab>=50 and ba>=50 then 8 else 0 end headline from pairs
  )
  insert into public.pair_scores(scope_id,person_a,person_b,best_ab,best_ba,best_ab_score_id,best_ba_score_id,reciprocal,headline_score,status)
  select p_scope,r.a,r.b,r.ab,r.ba,r.abid,r.baid,r.recip,r.headline,
    case when old.status='accepted' then 'accepted'
      when old.status='skipped' and (r.fp is not distinct from old.skipped_fingerprints or r.headline<50 or r.headline<old.skipped_at_score+10) then 'skipped'
      when old.status='stale' and abs(r.headline-old.headline_score)<10 then 'seen'
      when old.status in ('seen','withdrawn') then old.status
      else 'new' end
  from ranked r left join public.pair_scores old on old.scope_id=p_scope and old.person_a=r.a and old.person_b=r.b
  on conflict(scope_id,person_a,person_b) do update set
    best_ab=excluded.best_ab,best_ba=excluded.best_ba,best_ab_score_id=excluded.best_ab_score_id,best_ba_score_id=excluded.best_ba_score_id,
    reciprocal=excluded.reciprocal,headline_score=excluded.headline_score,status=excluded.status,computed_at=now(),updated_at=now();
  with valid_pairs as materialized (
    select distinct least(d.person_id,g.person_id) a,greatest(d.person_id,g.person_id) b
    from public.match_scores s join public.entries d on d.current_version_id=s.dream_version_id and d.state='active'
    join public.entries g on g.current_version_id=s.give_version_id and g.state='active'
    join public.entry_labels gl on gl.entry_version_id=g.current_version_id
    where s.scope_id=p_scope and s.status='current' and (gl.capacity_n is null or g.capacity_used<gl.capacity_n)
  )
  update public.pair_scores p set status='withdrawn',updated_at=now()
    where scope_id=p_scope and status not in ('accepted','withdrawn','skipped')
      and not exists(select 1 from valid_pairs v where v.a=p.person_a and v.b=p.person_b);
end $$;

-- A client cannot ask a service RPC to hydrate a forged current-version link.
create function public.check_current_version_owner() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.current_version_id is not null and not exists(select 1 from public.entry_versions where id=new.current_version_id and entry_id=new.id) then
    raise exception 'Current version must belong to its entry'; end if;
  return new;
end $$;
create trigger current_version_owner before update of current_version_id on public.entries for each row execute function public.check_current_version_owner();
revoke all on function public.check_current_version_owner() from public,anon,authenticated;
