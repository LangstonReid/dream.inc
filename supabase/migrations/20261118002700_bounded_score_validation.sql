-- Prepared only; do not apply to hosted until deployment is authorized.
-- match_scores.reason is already unconstrained text (not varchar(12)); keep
-- the complete <=20-word accepted reason. Display truncation is a projection.
alter table public.scoring_jobs drop constraint scoring_jobs_kind_check;
alter table public.scoring_jobs add constraint scoring_jobs_kind_check
  check(kind in ('score_entry','relabel_entry','recompute_pairs','retry_score_batches'));

create table public.score_batches (
  id uuid primary key default gen_random_uuid(),
  scope_id uuid not null references public.scopes(id) on delete cascade,
  dream_entry_id uuid not null references public.entries(id) on delete cascade,
  dream_version_id uuid not null references public.entry_versions(id) on delete cascade,
  scorer_version integer not null,
  batch_key text not null,
  candidate_ids uuid[] not null check(cardinality(candidate_ids) between 1 and 15),
  status text not null default 'ready' check(status in ('ready','running','retry_pending','completed','skipped')),
  validation_failures smallint not null default 0 check(validation_failures between 0 and 2),
  failure_code text check(failure_code in ('score_validation','retry_outcome_unknown','superseded')),
  lease_token uuid,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(dream_version_id,scorer_version,batch_key)
);
create index score_batches_pending on public.score_batches(scope_id,status);
alter table public.score_batches enable row level security;
revoke all on public.score_batches from public,anon,authenticated;
grant all on public.score_batches to service_role;

-- Existing verified account erasure deletes score tuples first. Remove both
-- outgoing AND incoming batch metadata without weakening immutable history.
create function public.purge_score_batch_for_deleted_score() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  delete from score_batches where dream_version_id=old.dream_version_id
    and scorer_version=old.scorer_version and old.give_version_id=any(candidate_ids);
  return old;
end $$;
revoke all on function public.purge_score_batch_for_deleted_score() from public,anon,authenticated;
create trigger purge_deleted_score_batches after delete on public.match_scores
  for each row execute function public.purge_score_batch_for_deleted_score();

-- Match JavaScript \s exactly, including NBSP/BOM/Unicode separators. Count
-- normalized whitespace without changing a single character of stored text.
create function public.score_reason_word_count(p_text text) returns integer
language sql immutable parallel safe set search_path='' as $$
  select case when normalized='' then 0 else cardinality(string_to_array(normalized,' ')) end
  from (select btrim(regexp_replace(p_text,
    U&'[\0009-\000D\0020\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]+',' ','g')) normalized) s
$$;
revoke all on function public.score_reason_word_count(text) from public,anon,authenticated;
grant execute on function public.score_reason_word_count(text) to service_role;

create function public.claim_score_batch(p_scope uuid,p_dream uuid,p_scorer integer,p_candidates uuid[])
returns table(id uuid,lease_token uuid,format_retry boolean)
language plpgsql security definer set search_path=public,pg_temp as $$
declare b score_batches; key text; valid_count integer;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  if coalesce(cardinality(p_candidates),0) not between 1 and 15
      or (select count(distinct x) from unnest(p_candidates) x)<>cardinality(p_candidates) then
    raise exception 'Invalid score batch candidates';
  end if;
  select md5(string_agg(x::text,',' order by x)) into key from unnest(p_candidates) x;
  insert into score_batches(scope_id,dream_entry_id,dream_version_id,scorer_version,batch_key,candidate_ids)
    values(p_scope,(select v.entry_id from entry_versions v where v.id=p_dream),
      p_dream,p_scorer,key,p_candidates) on conflict do nothing;
  select s.* into b from score_batches s where s.dream_version_id=p_dream
    and s.scorer_version=p_scorer and s.batch_key=key for update;
  if b.scope_id<>p_scope then raise exception 'Score batch scope mismatch'; end if;
  if b.status in ('completed','skipped') then return; end if;
  if b.status='running' and b.locked_at>now()-interval '15 minutes' then
    -- If a worker reclaimed its scoring-job lease before this batch lease
    -- expired, keep a delayed recovery job instead of silently losing work.
    perform enqueue_scoring('retry_score_batches',b.dream_entry_id,b.scope_id,'score batch lease recovery',
      greatest(1,ceil(extract(epoch from b.locked_at+interval '15 minutes'-now()))::integer+1));
    return;
  end if;
  -- A crashed formatting retry may already have been billed. Do not issue an
  -- unknowable second formatting retry or release its spending reservation.
  if b.status='running' and b.validation_failures=1 then
    update score_batches set status='skipped',failure_code='retry_outcome_unknown',
      lease_token=null,locked_at=null,updated_at=now() where score_batches.id=b.id;
    return;
  end if;
  select count(*) into valid_count from match_scores ms
    join entries d on d.current_version_id=ms.dream_version_id and d.state='active' and d.side='dream'
    join entries g on g.current_version_id=ms.give_version_id and g.state='active' and g.scope_id=d.scope_id
    where ms.scope_id=p_scope and ms.dream_version_id=p_dream and ms.scorer_version=p_scorer
      and ms.status='current' and ms.give_version_id=any(b.candidate_ids);
  if valid_count<>cardinality(b.candidate_ids) then
    update score_batches set status='skipped',failure_code='superseded',
      lease_token=null,locked_at=null,updated_at=now() where score_batches.id=b.id;
    return;
  end if;
  return query update score_batches s set status='running',lease_token=gen_random_uuid(),
    locked_at=now(),updated_at=now() where s.id=b.id
    returning s.id,s.lease_token,s.validation_failures=1;
end $$;

create function public.fail_score_batch(p_id uuid,p_lease uuid) returns text
language plpgsql security definer set search_path=public,pg_temp as $$
declare b score_batches; dream_entry uuid; outcome text;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  select * into b from score_batches where id=p_id and lease_token=p_lease and status='running' for update;
  if not found then raise exception 'Score batch lease lost'; end if;
  outcome:=case when b.validation_failures=0 then 'retry_pending' else 'skipped' end;
  update score_batches set validation_failures=validation_failures+1,status=outcome,
    failure_code='score_validation',lease_token=null,locked_at=null,updated_at=now() where id=p_id;
  if outcome='retry_pending' then
    select id into dream_entry from entries where current_version_id=b.dream_version_id
      and scope_id=b.scope_id and state='active';
    if dream_entry is not null then
      -- Separate kind: do not requeue all candidates or replace an edit job.
      perform enqueue_scoring('retry_score_batches',dream_entry,b.scope_id,'score batch validation retry');
    end if;
  end if;
  return outcome;
end $$;

create function public.release_score_batch(p_id uuid,p_lease uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  -- Provider/budget/storage failures are NOT validation failures.
  update score_batches set status=case when validation_failures=1 then 'retry_pending' else 'ready' end,
    lease_token=null,locked_at=null,updated_at=now()
    where id=p_id and lease_token=p_lease and status='running';
end $$;

create function public.write_score_batch(p_id uuid,p_lease uuid,p_scores jsonb) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare b score_batches; s jsonb; dim record; ids uuid[];
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  select * into b from score_batches where id=p_id and lease_token=p_lease and status='running' for update;
  if not found then raise exception 'Score batch lease lost'; end if;
  if p_scores is null or jsonb_typeof(p_scores)<>'array'
      or jsonb_array_length(p_scores)<>cardinality(b.candidate_ids) then
    raise exception 'Invalid score batch response';
  end if;
  -- Validate ALL rows, including the last reason, before performing ANY write.
  for s in select value from jsonb_array_elements(p_scores) loop
    if jsonb_typeof(s)<>'object' or (select count(*) from jsonb_object_keys(s))<>4
        or not s ?& array['candidateId','dims','total','reason']
        or jsonb_typeof(s->'candidateId')<>'string'
        or jsonb_typeof(s->'total')<>'number' or (s->>'total')::numeric not between 0 and 100
        or (s->>'total')::numeric<>trunc((s->>'total')::numeric)
        or jsonb_typeof(s->'reason')<>'string' or score_reason_word_count(s->>'reason') not between 1 and 20
        or jsonb_typeof(s->'dims')<>'object'
        or (select count(*) from jsonb_object_keys(s->'dims'))<>5
        or not (s->'dims') ?& array['direct','indirect','velocity','context','actionability'] then
      raise exception 'Invalid score batch response';
    end if;
    for dim in select * from jsonb_each(s->'dims') loop
      if jsonb_typeof(dim.value)<>'number' or dim.value::text::numeric not between 0 and 100 then
        raise exception 'Invalid score batch dimensions';
      end if;
    end loop;
  end loop;
  select array_agg((value->>'candidateId')::uuid order by (value->>'candidateId')::uuid) into ids
    from jsonb_array_elements(p_scores);
  if ids<>(select array_agg(x order by x) from unnest(b.candidate_ids) x) then
    raise exception 'Invalid score batch candidate tokens';
  end if;
  perform 1 from match_scores ms where ms.dream_version_id=b.dream_version_id
    and ms.scorer_version=b.scorer_version and ms.status='current' and ms.give_version_id=any(b.candidate_ids)
    for update;
  if (select count(*) from match_scores ms where ms.dream_version_id=b.dream_version_id
      and ms.scorer_version=b.scorer_version and ms.status='current'
      and ms.give_version_id=any(b.candidate_ids))<>cardinality(b.candidate_ids) then
    raise exception 'Score batch current versions changed';
  end if;
  update match_scores ms set llm_score=(s.value->>'total')::numeric::integer,dims=s.value->'dims',
    reason=s.value->>'reason',scored_at=now()
    from jsonb_array_elements(p_scores) s
    where ms.dream_version_id=b.dream_version_id and ms.give_version_id=(s.value->>'candidateId')::uuid
      and ms.scorer_version=b.scorer_version and ms.status='current' and ms.llm_score is null;
  update score_batches set status='completed',lease_token=null,locked_at=null,updated_at=now() where id=p_id;
end $$;

revoke all on function public.claim_score_batch(uuid,uuid,integer,uuid[]),
  public.fail_score_batch(uuid,uuid),public.release_score_batch(uuid,uuid),
  public.write_score_batch(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.claim_score_batch(uuid,uuid,integer,uuid[]),
  public.fail_score_batch(uuid,uuid),public.release_score_batch(uuid,uuid),
  public.write_score_batch(uuid,uuid,jsonb) to service_role;
