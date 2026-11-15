create function public.jaccard(a text[],b text[]) returns numeric
language sql immutable parallel safe set search_path='' as $$
  with aa as (select distinct lower(btrim(x)) v from unnest(coalesce(a,'{}')) x where btrim(x)<>''),
       bb as (select distinct lower(btrim(x)) v from unnest(coalesce(b,'{}')) x where btrim(x)<>'')
  select coalesce((select count(*) from (select v from aa intersect select v from bb) i)::numeric /
    nullif((select count(*) from (select v from aa union select v from bb) u),0),0)
$$;
create function public.candidate_gives(p_dream_version_id uuid,p_k int default 15)
returns table(give_version_id uuid,give_person_id uuid,prescore int,parts jsonb)
language sql stable set search_path='' as $$
  with dream as (
    select v.id,e.scope_id,e.person_id,l.*,emb.embedding,emb.embedding_space
    from public.entry_versions v join public.entries e on e.current_version_id=v.id
    join public.entry_labels l on l.entry_version_id=v.id
    left join public.entry_embeddings emb on emb.entry_version_id=v.id and emb.kind='counterpart'
    where v.id=p_dream_version_id and e.side='dream' and e.state='active'
  ), gated as (
    select g.id,g.person_id,g.side,d.urgency,d.embedding_space dream_space,
      gl.proof_strength,g.capacity_used,gl.capacity_n,
      a.weight * m.weight *25 as fit,
      public.jaccard(d.who_tags,gl.provider_tags)*25 + case when d.entities && gl.entities then 10 else 0 end as who,
      public.jaccard(d.self_tags||d.stage_tags,gl.who_for_tags||gl.stage_tags)*15 as context,
      public.jaccard(d.domain_tags,gl.domain_tags)*15 as domain,
      case when de.embedding is null or d.embedding is null or de.embedding_space<>d.embedding_space then 0
        else greatest(0,least(20,((1-(d.embedding operator(extensions.<=>) de.embedding))-.6)/.35*20)) end as semantic,
      a.counter_side='dream' as mirror
    from dream d
    join public.entries g on g.scope_id=d.scope_id and g.person_id<>d.person_id and g.state='active'
    join public.entry_labels gl on gl.entry_version_id=g.current_version_id
    join public.category_adjacency a on a.dream_category=d.category and a.give_category=gl.category and a.weight>0 and a.counter_side=g.side
    join public.modality_compat m on m.dream_modality=d.modality and m.give_modality=gl.modality and m.weight>0
    left join public.entry_embeddings de on de.entry_version_id=g.current_version_id and de.kind='counterpart'
    where (gl.capacity_n is null or g.capacity_used<gl.capacity_n)
      and ((d.remote_ok and gl.remote_ok) or
        (nullif(d.geo->>'region','') is not null and d.geo->>'region'=gl.geo->>'region'))
      and exists(select 1 from public.scope_memberships sm where sm.person_id=g.person_id and sm.scope_id=g.scope_id and sm.left_at is null and sm.onboarding_completed_at is not null)
  ), calculated as (
    select g.*,greatest(0,least(100,round((fit+who+context+domain+semantic)*
      case proof_strength when 0 then .7 when 1 then .85 when 2 then 1 else 1.05 end+
      case when urgency='this_month' and (capacity_n is null or capacity_used<capacity_n) then 5 else 0 end)))::int score
    from gated g
  )
  select e.current_version_id,c.person_id,c.score,
    jsonb_build_object('fit',c.fit,'who',c.who,'context',c.context,'domain',c.domain,'semantic',c.semantic,'mirror',c.mirror)
  from calculated c join public.entries e on e.id=c.id order by c.score desc,e.current_version_id
  -- p_k is a Stage B budget, not a SQL LIMIT: every gated row is retained.
$$;

create function public.enqueue_scoring(p_kind text,p_entry uuid,p_scope uuid,p_reason text,p_delay int default 0)
returns void language plpgsql set search_path='' as $$
begin
  if p_entry is null then
    insert into public.scoring_jobs(kind,scope_id,reason,run_after)
      values(p_kind,p_scope,p_reason,now()+make_interval(secs=>p_delay))
      on conflict(kind,scope_id) where status='queued' and entry_id is null
      do update set reason=excluded.reason,run_after=excluded.run_after;
  else
    insert into public.scoring_jobs(kind,entry_id,scope_id,reason,run_after)
      values(p_kind,p_entry,p_scope,p_reason,now()+make_interval(secs=>p_delay))
      on conflict(kind,entry_id) where status='queued' and entry_id is not null
      do update set reason=excluded.reason,run_after=excluded.run_after;
  end if;
end $$;

create function public.save_entry(
  p_person uuid,p_scope uuid,p_side text,p_position smallint,p_slots jsonb,p_template text,
  p_raw text,p_text text,p_labels jsonb,p_full text,p_counterpart text,p_space text,
  p_template_version int default 1
) returns uuid language plpgsql set search_path='' as $$
declare
  ent public.entries; old_label public.entry_labels; ver uuid:=gen_random_uuid();
  old_version uuid; lab public.entry_labels; h text;
begin
  if not exists(select 1 from public.scope_memberships where scope_id=p_scope and person_id=p_person and left_at is null) then
    raise exception 'Not a member of this scope'; end if;
  -- Serialize saves to a logical slot, including first insert races.
  perform pg_advisory_xact_lock(hashtextextended(p_person::text||p_scope::text||p_side||p_position,0));
  select * into ent from public.entries where person_id=p_person and scope_id=p_scope and side=p_side and position=p_position for update;
  h:=encode(extensions.digest(convert_to(jsonb_build_object('accepted_text',p_text,'slots',p_slots)::text,'UTF8'),'sha256'),'hex');
  if ent.id is not null and exists(select 1 from public.entry_versions where id=ent.current_version_id and content_hash=h)
    and ent.state<>'deleted' then return ent.current_version_id; end if;
  if ent.id is null then
    insert into public.entries(person_id,scope_id,side,position) values(p_person,p_scope,p_side,p_position) returning * into ent;
  end if;
  old_version:=ent.current_version_id;
  select * into old_label from public.entry_labels where entry_version_id=old_version;
  insert into public.entry_versions(id,entry_id,raw_text,accepted_text,slots,template_id,template_version,content_hash)
    values(ver,ent.id,p_raw,p_text,p_slots,p_template,p_template_version,h);
  lab:=jsonb_populate_record(null::public.entry_labels,p_labels||jsonb_build_object('entry_version_id',ver,'created_at',now()));
  insert into public.entry_labels select (lab).*;
  insert into public.entry_embeddings(entry_version_id,kind,embedding,embedding_space)
    values(ver,'full',p_full::extensions.vector,p_space),(ver,'counterpart',p_counterpart::extensions.vector,p_space);
  update public.entries set current_version_id=ver,state=case when state='deleted' then 'active' else state end,updated_at=now() where id=ent.id;
  if old_label.matching_fingerprint=lab.matching_fingerprint then
    -- Preserve score history and accepted matches: clone cache rows, never
    -- rewrite historical version ids. Pair references are recomputed cheaply.
    insert into public.match_scores(scope_id,dream_version_id,give_version_id,prescore,prescore_parts,llm_score,dims,reason,scorer_version)
      select scope_id,case when dream_version_id=old_version then ver else dream_version_id end,
        case when give_version_id=old_version then ver else give_version_id end,
        prescore,prescore_parts,llm_score,dims,reason,scorer_version
      from public.match_scores where status='current' and (dream_version_id=old_version or give_version_id=old_version)
      on conflict do nothing;
    update public.match_scores set status='superseded' where status='current' and (dream_version_id=old_version or give_version_id=old_version);
    -- No paid re-scoring and no score_entry job for cosmetic changes.
    perform public.recompute_scope_pairs(p_scope);
  else
    update public.match_scores set status='superseded' where status='current' and (dream_version_id=old_version or give_version_id=old_version);
    update public.pair_scores set status='stale',updated_at=now()
      where scope_id=p_scope and status not in ('accepted','skipped','withdrawn') and p_person in (person_a,person_b);
    perform public.enqueue_scoring('score_entry',ent.id,p_scope,'fingerprint changed',90);
  end if;
  return ver;
end $$;

create function public.delete_entry(p_person uuid,p_entry uuid) returns void
language plpgsql set search_path='' as $$
declare e public.entries;
begin
  select * into e from public.entries where id=p_entry and person_id=p_person for update;
  if not found then raise exception 'Entry not found'; end if;
  update public.entries set state='deleted',updated_at=now() where id=p_entry;
  update public.pair_scores ps set status='withdrawn',updated_at=now()
    where ps.scope_id=e.scope_id and ps.status<>'accepted' and
      (ps.best_ab_score_id in (select id from public.match_scores where dream_version_id=e.current_version_id or give_version_id=e.current_version_id)
      or ps.best_ba_score_id in (select id from public.match_scores where dream_version_id=e.current_version_id or give_version_id=e.current_version_id));
  update public.match_scores set status='superseded' where status='current' and
    (dream_version_id=e.current_version_id or give_version_id=e.current_version_id);
  perform public.enqueue_scoring('recompute_pairs',null,e.scope_id,'entry deleted');
end $$;

create function public.complete_onboarding(p_person uuid,p_scope uuid) returns void
language plpgsql set search_path='' as $$
declare e record;
begin
  update public.scope_memberships set onboarding_completed_at=coalesce(onboarding_completed_at,now())
    where person_id=p_person and scope_id=p_scope and left_at is null;
  if not found then raise exception 'Not a member of this scope'; end if;
  for e in select id from public.entries where person_id=p_person and scope_id=p_scope and state='active'
  loop perform public.enqueue_scoring('score_entry',e.id,p_scope,'onboarding completed'); end loop;
end $$;

create function public.recompute_scope_pairs(p_scope uuid) returns void
language plpgsql set search_path='' as $$
declare r record; old public.pair_scores; nstatus text; fp text[];
begin
  for r in
    with eligible as (
      select s.*,d.person_id dp,g.person_id gp,coalesce(s.llm_score,s.prescore) val
      from public.match_scores s
      join public.entries d on d.current_version_id=s.dream_version_id and d.state='active'
      join public.entries g on g.current_version_id=s.give_version_id and g.state='active'
      join public.entry_labels gl on gl.entry_version_id=g.current_version_id
      where s.scope_id=p_scope and s.status='current'
        and (gl.capacity_n is null or g.capacity_used<gl.capacity_n)
    ), best as (
      select distinct on (dp,gp) * from eligible order by dp,gp,val desc,scored_at desc,id
    ), pairs as (
      select least(dp,gp) a,greatest(dp,gp) b,
        coalesce(max(val) filter(where dp<gp),0) ab,coalesce(max(val) filter(where dp>gp),0) ba,
        (array_agg(id) filter(where dp<gp))[1] abid,(array_agg(id) filter(where dp>gp))[1] baid
      from best group by least(dp,gp),greatest(dp,gp)
    )
    select *,ab>=50 and ba>=50 reciprocal,greatest(ab,ba)+case when ab>=50 and ba>=50 then 8 else 0 end headline from pairs
  loop
    select * into old from public.pair_scores where scope_id=p_scope and person_a=r.a and person_b=r.b for update;
    select array_agg(distinct l.matching_fingerprint order by l.matching_fingerprint) into fp
      from public.match_scores s join public.entry_labels l on l.entry_version_id in (s.dream_version_id,s.give_version_id)
      where s.id in (r.abid,r.baid);
    nstatus:='new';
    if old.status='accepted' then nstatus:='accepted';
    elsif old.status='skipped' then
      if fp is not distinct from old.skipped_fingerprints or r.headline<50 or r.headline<old.skipped_at_score+10 then nstatus:='skipped'; end if;
    elsif old.status='stale' then nstatus:=case when abs(r.headline-old.headline_score)>=10 then 'new' else 'seen' end;
    elsif old.status='withdrawn' then nstatus:='withdrawn';
    elsif old.status='seen' then nstatus:='seen';
    end if;
    insert into public.pair_scores(scope_id,person_a,person_b,best_ab,best_ba,best_ab_score_id,best_ba_score_id,reciprocal,headline_score,status)
      values(p_scope,r.a,r.b,r.ab,r.ba,r.abid,r.baid,r.reciprocal,r.headline,nstatus)
      on conflict(scope_id,person_a,person_b) do update set
        best_ab=excluded.best_ab,best_ba=excluded.best_ba,best_ab_score_id=excluded.best_ab_score_id,
        best_ba_score_id=excluded.best_ba_score_id,reciprocal=excluded.reciprocal,headline_score=excluded.headline_score,
        status=excluded.status,computed_at=now(),updated_at=now();
  end loop;
  update public.pair_scores p set status='withdrawn',updated_at=now()
    where scope_id=p_scope and status not in ('accepted','withdrawn','skipped') and not exists(
      select 1 from public.match_scores s join public.entries d on d.current_version_id=s.dream_version_id and d.state='active'
      join public.entries g on g.current_version_id=s.give_version_id and g.state='active'
      join public.entry_labels gl on gl.entry_version_id=g.current_version_id
      where s.scope_id=p_scope and s.status='current' and least(d.person_id,g.person_id)=p.person_a and greatest(d.person_id,g.person_id)=p.person_b
        and (gl.capacity_n is null or g.capacity_used<gl.capacity_n));
end $$;

create function public.pair_action(p_actor uuid,p_scope uuid,p_a uuid,p_b uuid,p_action text) returns uuid
language plpgsql security definer set search_path='' as $$
declare p public.pair_scores; s public.match_scores; give_entry public.entries; cap int; mid uuid; fps text[];
begin
  if not exists(select 1 from public.scope_memberships where person_id=p_actor and scope_id=p_scope and role in ('organizer','host') and left_at is null) then
    raise exception 'Organizer access required'; end if;
  -- Consistent scope lock serializes accept, save, capacity and pair aggregation.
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
  update public.entries set capacity_used=capacity_used+1,
    state=case when cap is not null and capacity_used+1>=cap then 'paused' else state end,updated_at=now() where id=give_entry.id;
  update public.pair_scores set status='accepted',updated_at=now() where scope_id=p_scope and person_a=p.person_a and person_b=p.person_b;
  perform public.enqueue_scoring('recompute_pairs',null,p_scope,'pair accepted');
  return mid;
end $$;

create function public.claim_scoring_job() returns setof public.scoring_jobs
language plpgsql set search_path='' as $$
begin
  update public.scoring_jobs set status=case when attempts>=3 then 'failed' else 'queued' end,
    locked_at=null,lease_token=null,error='worker lease expired'
    where status='running' and locked_at<now()-interval '5 minutes';
  return query update public.scoring_jobs set status='running',locked_at=now(),attempts=attempts+1,lease_token=gen_random_uuid()
    where id=(select id from public.scoring_jobs where status='queued' and run_after<=now() and attempts<3 order by run_after,id for update skip locked limit 1)
    returning *;
end $$;
create function public.reserve_spend(p_scope uuid,p_kind text,p_model text,p_cents numeric) returns uuid
language plpgsql set search_path='' as $$
declare org uuid; budget int; spent numeric; rid uuid;
begin
  select organization_id into org from public.scopes where id=p_scope;
  if org is null then raise exception 'A funded organization is required'; end if;
  select ai_budget_cents into budget from public.organizations where id=org for update;
  select coalesce(sum(cents),0) into spent from public.ai_spend_ledger
    where organization_id=org and created_at>=date_trunc('month',now());
  if p_cents<=0 or spent+p_cents>budget then raise exception 'budget'; end if;
  insert into public.ai_spend_ledger(scope_id,organization_id,kind,model,cents,reservation)
    values(p_scope,org,p_kind,p_model,p_cents,true) returning id into rid;
  return rid;
end $$;
-- Only the authenticated server may invoke database mutations or candidate SQL.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('jaccard','candidate_gives','enqueue_scoring','save_entry','delete_entry','complete_onboarding','recompute_scope_pairs','pair_action','claim_scoring_job','reserve_spend')
  loop
    execute format('revoke all on function %s from public,anon,authenticated',f.signature);
    execute format('grant execute on function %s to service_role',f.signature);
  end loop;
end $$;
