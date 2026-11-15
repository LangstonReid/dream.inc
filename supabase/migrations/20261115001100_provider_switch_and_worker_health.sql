alter table public.organizations alter column ai_budget_cents set default 500;
create table public.matching_provider_state (
  singleton boolean primary key default true check(singleton),
  provider text not null default 'stub' check(provider in ('stub','openai')),
  switching boolean not null default false,
  lease uuid, heartbeat timestamptz, last_claim_at timestamptz
);
insert into public.matching_provider_state(singleton) values(true);
alter table public.matching_provider_state enable row level security;
revoke all on public.matching_provider_state from anon,authenticated;
grant all on public.matching_provider_state to service_role;

-- One query can use only the dream's embedding space, never a partial blend.
create or replace function public.candidate_gives(p_dream_version_id uuid,p_k int default 15)
returns table(give_version_id uuid,give_person_id uuid,prescore int,parts jsonb)
language sql stable set search_path='' as $$
  with dream as (
    select v.id,e.scope_id,e.person_id,l.*,emb.embedding,emb.embedding_space
    from public.entry_versions v join public.entries e on e.current_version_id=v.id
    join public.entry_labels l on l.entry_version_id=v.id
    join public.entry_embeddings emb on emb.entry_version_id=v.id and emb.kind='counterpart'
    where v.id=p_dream_version_id and e.side='dream' and e.state='active'
  ), gated as (
    select g.id,g.person_id,d.urgency,gl.proof_strength,g.capacity_used,gl.capacity_n,
      a.weight*m.weight*25 as fit,
      public.jaccard(d.who_tags,gl.provider_tags)*25+case when d.entities && gl.entities then 10 else 0 end as who,
      public.jaccard(d.self_tags||d.stage_tags,gl.who_for_tags||gl.stage_tags)*15 as context,
      public.jaccard(d.domain_tags,gl.domain_tags)*15 as domain,
      greatest(0,least(20,((1-(d.embedding operator(extensions.<=>) de.embedding))-.6)/.35*20)) as semantic,
      a.counter_side='dream' as mirror
    from dream d
    join public.entries g on g.scope_id=d.scope_id and g.person_id<>d.person_id and g.state='active'
    join public.entry_labels gl on gl.entry_version_id=g.current_version_id
    join public.category_adjacency a on a.dream_category=d.category and a.give_category=gl.category and a.weight>0 and a.counter_side=g.side
    join public.modality_compat m on m.dream_modality=d.modality and m.give_modality=gl.modality and m.weight>0
    join public.entry_embeddings de on de.entry_version_id=g.current_version_id and de.kind='counterpart' and de.embedding_space=d.embedding_space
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
$$;

-- Block claims during conversion and prevent an old stub process from
-- writing stub scores after the operator has switched to the paid provider.
alter function public.claim_scoring_job() rename to claim_scoring_job_unchecked;
create function public.claim_scoring_job(p_provider text default 'stub')
returns setof public.scoring_jobs language plpgsql security definer set search_path=public,pg_temp as $$
declare state matching_provider_state; job scoring_jobs;
begin
  select * into state from matching_provider_state where singleton for update;
  if state.provider<>p_provider or (state.switching and state.heartbeat>now()-interval '5 minutes') then return; end if;
  select * into job from claim_scoring_job_unchecked();
  if job.id is not null then
    update matching_provider_state set last_claim_at=now() where singleton;
    return next job;
  end if;
end $$;
create function public.matching_worker_health() returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
  select jsonb_build_object('last_claim_at',(select last_claim_at from matching_provider_state where singleton),
    'queued',count(*) filter(where status='queued'),'running',count(*) filter(where status='running'),
    'failed',count(*) filter(where status='failed')) from scoring_jobs
$$;

create function public.begin_provider_switch(p_lease uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare state matching_provider_state;
begin
  if p_lease is null then raise exception 'Missing provider-switch lease'; end if;
  select * into state from matching_provider_state where singleton for update;
  if state.switching and state.heartbeat>now()-interval '5 minutes' then raise exception 'Another provider switch is running'; end if;
  update matching_provider_state set switching=true,lease=p_lease,heartbeat=now() where singleton;
end $$;

create function public.refresh_provider_version(p_lease uuid,p_entry uuid,p_expected uuid,p_labels jsonb,p_full text,p_counterpart text,p_space text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare ent entries; old entry_versions; ver uuid:=gen_random_uuid();
begin
  if not exists(select 1 from matching_provider_state where singleton and switching and lease=p_lease)
    then raise exception 'Provider-switch lease expired'; end if;
  if p_space<>'openai-te3s-1536' then raise exception 'Unexpected embedding space'; end if;
  select * into ent from entries where id=p_entry and state<>'deleted' for update;
  if ent.id is null or ent.current_version_id is distinct from p_expected then raise exception 'Entry changed during provider switch; retry'; end if;
  select * into old from entry_versions where id=p_expected;
  insert into entry_versions select (jsonb_populate_record(null::entry_versions,
    to_jsonb(old)||jsonb_build_object('id',ver,'created_at',now()))).*;
  insert into entry_labels select (jsonb_populate_record(null::entry_labels,
    p_labels||jsonb_build_object('entry_version_id',ver,'created_at',now()))).*;
  insert into entry_embeddings(entry_version_id,kind,embedding,embedding_space)
    values(ver,'full',p_full::extensions.vector,p_space),(ver,'counterpart',p_counterpart::extensions.vector,p_space);
  update entries set current_version_id=ver,updated_at=now() where id=ent.id;
  update match_scores set status='superseded' where status='current' and (dream_version_id=p_expected or give_version_id=p_expected);
  update pair_scores set status='stale',updated_at=now() where scope_id=ent.scope_id
    and ent.person_id in (person_a,person_b) and status in ('new','seen','stale');
  update matching_provider_state set heartbeat=now() where singleton and lease=p_lease;
  return ver;
end $$;

create function public.finish_provider_switch(p_lease uuid,p_success boolean,p_label_model text) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform 1 from matching_provider_state where singleton and switching and lease=p_lease for update;
  if not found then raise exception 'Provider-switch lease expired'; end if;
  if p_success then
    if exists(select 1 from entries e join entry_versions v on v.id=e.current_version_id where e.state<>'deleted'
      and ((select count(*) from entry_embeddings b where b.entry_version_id=v.id and b.embedding_space='openai-te3s-1536')<>2
        or not exists(select 1 from entry_labels l where l.entry_version_id=v.id)
        or (exists(select 1 from jsonb_each(v.slots) s where s.value->>'source'='typed')
          and not exists(select 1 from entry_labels l where l.entry_version_id=v.id and l.labeler=p_label_model))))
      then raise exception 'Some current versions still need conversion'; end if;
    update match_scores set status='superseded' where status='current';
    update pair_scores set status='stale',updated_at=now() where status in ('new','seen');
    insert into scoring_jobs(kind,entry_id,scope_id,reason)
      select 'score_entry',id,scope_id,'provider switched' from entries where state='active'
      on conflict(kind,entry_id) where status='queued' and entry_id is not null
      do update set reason=excluded.reason,run_after=now();
    update matching_provider_state set provider='openai' where singleton;
  end if;
  update matching_provider_state set switching=false,lease=null,heartbeat=now() where singleton;
end $$;

alter function public.matching_admin_metrics() rename to matching_admin_metrics_base;
create function public.matching_admin_metrics() returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
  select matching_admin_metrics_base()||jsonb_build_object('monthly_spend_by_organization',
    coalesce((select jsonb_agg(jsonb_build_object('organization_id',o.id,'name',o.name,'budget_cents',o.ai_budget_cents,
      'spent_cents',coalesce(s.cents,0),'remaining_cents',greatest(0,o.ai_budget_cents-coalesce(s.cents,0))))
      from organizations o left join (select organization_id,sum(cents) cents from ai_spend_ledger
        where created_at>=date_trunc('month',now()) group by organization_id) s on s.organization_id=o.id),'[]'::jsonb))
$$;
revoke all on function public.claim_scoring_job(text),public.matching_worker_health(),public.begin_provider_switch(uuid),
  public.refresh_provider_version(uuid,uuid,uuid,jsonb,text,text,text),public.finish_provider_switch(uuid,boolean,text),
  public.matching_admin_metrics() from public,anon,authenticated;
grant execute on function public.claim_scoring_job(text),public.matching_worker_health(),public.begin_provider_switch(uuid),
  public.refresh_provider_version(uuid,uuid,uuid,jsonb,text,text,text),public.finish_provider_switch(uuid,boolean,text),
  public.matching_admin_metrics() to service_role;
notify pgrst,'reload schema';
