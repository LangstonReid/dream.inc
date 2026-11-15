-- Additive first: the capture migration is immutable. Its tables are retained
-- as rollback archives until the compatibility migration replaces their names.
create extension if not exists vector with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create table public.people (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  email text not null unique check(email = lower(email)),
  phone text, display_name text not null default '',
  first_name text not null default '', last_name text not null default '',
  account_settings jsonb not null default '{}',
  preferences jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.people(id),
  name text not null,
  plan text not null default 'event' check(plan in ('event','community','enterprise')),
  ai_budget_cents int not null default 500 check(ai_budget_cents >= 0),
  created_at timestamptz not null default now()
);
create table public.events (
  id uuid primary key default gen_random_uuid(),
  legacy_id text not null unique,
  organization_id uuid not null references public.organizations(id),
  owner_id uuid not null references public.people(id),
  token text not null unique,
  name text not null,
  active boolean not null default true,
  -- Presentation settings only; entry contents live exclusively in versions.
  presentation jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.scopes (
  id uuid primary key default gen_random_uuid(),
  kind text not null check(kind in ('event','organization','global')),
  organization_id uuid references public.organizations(id),
  event_id uuid unique references public.events(id),
  name text not null,
  labels jsonb not null default '{}', branding jsonb not null default '{}',
  active boolean not null default true, created_at timestamptz not null default now()
);
create table public.scope_memberships (
  scope_id uuid not null references public.scopes(id),
  person_id uuid not null references public.people(id),
  role text not null default 'attendee' check(role in ('attendee','host','organizer')),
  joined_at timestamptz not null default now(), left_at timestamptz,
  onboarding_completed_at timestamptz,
  profile_settings jsonb not null default '{}',
  primary key(scope_id,person_id)
);
create index memberships_person on public.scope_memberships(person_id,scope_id);
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id),
  scope_id uuid not null references public.scopes(id),
  side text not null check(side in ('dream','give')),
  position smallint not null check(position between 1 and 3),
  state text not null default 'active' check(state in ('active','dormant','fulfilled','paused','deleted')),
  current_version_id uuid,
  capacity_used int not null default 0 check(capacity_used >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(person_id,scope_id,side,position)
);
create index entries_scope_side on public.entries(scope_id,side,state);
create table public.entry_versions (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.entries(id),
  raw_text text not null, polished_text text,
  accepted_text text not null check(length(btrim(accepted_text)) between 3 and 2000),
  slots jsonb not null default '{}',
  template_id text not null, template_version int not null default 1,
  content_hash text not null, created_at timestamptz not null default now()
);
alter table public.entries add constraint entries_current_version foreign key(current_version_id) references public.entry_versions(id) deferrable initially deferred;
create index versions_entry on public.entry_versions(entry_id);
create table public.entry_labels (
  entry_version_id uuid primary key references public.entry_versions(id),
  category text not null, category_source text not null check(category_source in ('user','classifier')),
  category_confidence numeric, sub_template text,
  modality text not null check(modality in ('money','intro','conversation','ongoing','work','access','commitment')),
  domain_tags text[] not null default '{}', who_tags text[] not null default '{}',
  provider_tags text[] not null default '{}', who_for_tags text[] not null default '{}',
  self_tags text[] not null default '{}', stage_tags text[] not null default '{}',
  entities text[] not null default '{}', tags_raw text[] not null default '{}',
  geo jsonb, remote_ok boolean not null default true,
  urgency text check(urgency in ('this_month','3_months','this_year','no_rush')),
  capacity_n int check(capacity_n > 0), cadence text,
  proof_strength smallint not null default 0 check(proof_strength between 0 and 3),
  specificity numeric not null default .5 check(specificity between 0 and 1),
  flags text[] not null default '{}', language text not null default 'en',
  matching_fingerprint text not null, label_version int not null,
  labeler text not null, created_at timestamptz not null default now()
);
create index labels_domain on public.entry_labels using gin(domain_tags);
create index labels_who on public.entry_labels using gin(who_tags);
create index labels_provider on public.entry_labels using gin(provider_tags);
create index labels_for on public.entry_labels using gin(who_for_tags);
create index labels_entities on public.entry_labels using gin(entities);
create table public.entry_embeddings (
  entry_version_id uuid not null references public.entry_versions(id),
  kind text not null check(kind in ('full','counterpart')),
  embedding extensions.vector(1536) not null,
  -- Never compare vectors from different providers/spaces.
  embedding_space text not null default 'stub-bow-v1',
  created_at timestamptz not null default now(),
  primary key(entry_version_id,kind)
);
create index embeddings_counterpart_hnsw on public.entry_embeddings
  using hnsw(embedding extensions.vector_cosine_ops) where kind='counterpart';
create table public.match_scores (
  id uuid primary key default gen_random_uuid(),
  scope_id uuid not null references public.scopes(id),
  dream_version_id uuid not null references public.entry_versions(id),
  give_version_id uuid not null references public.entry_versions(id),
  prescore int not null check(prescore between 0 and 100),
  prescore_parts jsonb not null default '{}',
  llm_score int check(llm_score between 0 and 100),
  dims jsonb, reason text, scorer_version int not null,
  status text not null default 'current' check(status in ('current','superseded')),
  scored_at timestamptz not null default now(),
  unique(dream_version_id,give_version_id,scorer_version)
);
create index scores_dream on public.match_scores(dream_version_id);
create index scores_give on public.match_scores(give_version_id);
create index scores_scope on public.match_scores(scope_id,status);
create table public.pair_scores (
  scope_id uuid not null references public.scopes(id),
  person_a uuid not null references public.people(id),
  person_b uuid not null references public.people(id),
  best_ab int not null default 0, best_ab_score_id uuid references public.match_scores(id),
  best_ba int not null default 0, best_ba_score_id uuid references public.match_scores(id),
  reciprocal boolean not null default false, headline_score int not null default 0,
  status text not null default 'new' check(status in ('new','seen','stale','skipped','accepted','withdrawn')),
  skipped_at_score int, skipped_version_ids uuid[],
  skipped_fingerprints text[], computed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(scope_id,person_a,person_b), check(person_a < person_b)
);
create index pairs_rank on public.pair_scores(scope_id,status,headline_score desc);
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  scope_id uuid not null references public.scopes(id),
  person_a uuid not null references public.people(id), person_b uuid not null references public.people(id),
  matched_dream_version_id uuid not null references public.entry_versions(id),
  matched_give_version_id uuid not null references public.entry_versions(id),
  accepted_by_organizer_id uuid not null references public.people(id),
  accepted_at timestamptz not null default now(),
  accepted_by_a_at timestamptz, accepted_by_b_at timestamptz, unlocked_at timestamptz,
  intro_text text, outcome_note text, created_at timestamptz not null default now(),
  unique(scope_id,person_a,person_b), check(person_a < person_b),
  check(unlocked_at is null or (accepted_by_a_at is not null and accepted_by_b_at is not null))
);
create table public.scoring_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check(kind in ('score_entry','relabel_entry','recompute_pairs')),
  entry_id uuid references public.entries(id), scope_id uuid not null references public.scopes(id),
  reason text not null, run_after timestamptz not null default now(),
  status text not null default 'queued' check(status in ('queued','running','done','failed')),
  attempts int not null default 0, locked_at timestamptz, error text,
  -- Lease token prevents an expired worker from finishing a reclaimed job.
  lease_token uuid, created_at timestamptz not null default now()
);
create unique index jobs_debounce on public.scoring_jobs(kind,entry_id) where status='queued' and entry_id is not null;
create unique index jobs_scope_debounce on public.scoring_jobs(kind,scope_id) where status='queued' and entry_id is null;
create index jobs_ready on public.scoring_jobs(status,run_after);
create table public.ai_spend_ledger (
  id uuid primary key default gen_random_uuid(),
  scope_id uuid references public.scopes(id), organization_id uuid references public.organizations(id),
  kind text not null check(kind in ('label','embed','score','why')),
  model text not null, tokens_in int not null default 0, tokens_out int not null default 0,
  cents numeric not null check(cents >= 0),
  reservation boolean not null default false,
  created_at timestamptz not null default now()
);
create index ledger_month on public.ai_spend_ledger(organization_id,created_at);
create table public.label_disagreements (
  id uuid primary key default gen_random_uuid(), entry_version_id uuid not null references public.entry_versions(id),
  user_category text not null, classifier_category text not null, confidence numeric,
  created_at timestamptz not null default now()
);
create table public.taxonomy_terms (
  id text primary key, kind text not null check(kind in ('domain','role','stage','geo')),
  canonical text not null, synonyms text[] not null default '{}',
  parent_id text references public.taxonomy_terms(id), created_at timestamptz not null default now()
);
create table public.taxonomy_candidates (
  term text primary key, kind text not null, occurrences int not null default 1,
  example_version_ids uuid[] not null default '{}',
  first_seen timestamptz not null default now(), last_seen timestamptz not null default now()
);
create table public.chip_tag_map (
  template_id text not null, slot text not null, chip_text text not null,
  labels jsonb not null, primary key(template_id,slot,chip_text)
);
create table public.category_adjacency (
  dream_category text not null, give_category text not null,
  weight numeric not null check(weight between 0 and 1),
  counter_side text not null default 'give' check(counter_side in ('give','dream')),
  note text, primary key(dream_category,give_category,counter_side)
);
create table public.modality_compat (
  dream_modality text not null, give_modality text not null,
  weight numeric not null check(weight between 0 and 1),
  primary key(dream_modality,give_modality)
);
-- Auth helpers avoid recursive policy joins. They never expose raw rows.
create function public.current_person_id() returns uuid
language sql stable security definer set search_path='' as $$
  select id from public.people where auth_user_id=auth.uid()
$$;
create function public.manages_scope(s uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.scope_memberships
    where scope_id=s and person_id=public.current_person_id() and role in ('organizer','host') and left_at is null)
$$;
create function public.belongs_to_scope(s uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.scope_memberships where scope_id=s and person_id=public.current_person_id() and left_at is null)
$$;
create function public.can_read_person(p uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select p=public.current_person_id() or exists(select 1 from public.scope_memberships m
    where m.person_id=p and m.left_at is null and public.manages_scope(m.scope_id))
$$;
do $$
declare t text;
begin
  foreach t in array array['people','organizations','events','scopes','scope_memberships','entries','entry_versions','entry_labels',
    'entry_embeddings','match_scores','pair_scores','matches','scoring_jobs','ai_spend_ledger','label_disagreements',
    'taxonomy_terms','taxonomy_candidates','chip_tag_map','category_adjacency','modality_compat']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
    execute format('grant all on public.%I to service_role',t);
  end loop;
end $$;
-- Server is the sole writer; authenticated clients get only explicit reads.
grant select(id,auth_user_id,email,phone,display_name,first_name,last_name,created_at) on public.people to authenticated;
create policy people_read on public.people for select to authenticated using(public.can_read_person(id));
grant select on public.scopes,public.events,public.organizations,public.scope_memberships,public.entries,public.entry_versions,public.pair_scores,public.matches to authenticated;
create policy org_read on public.organizations for select to authenticated using(owner_id=public.current_person_id());
create policy event_read on public.events for select to authenticated using(owner_id=public.current_person_id() or exists(select 1 from public.scopes s where s.event_id=events.id and public.belongs_to_scope(s.id)));
create policy scope_read on public.scopes for select to authenticated using(public.belongs_to_scope(id));
create policy member_read on public.scope_memberships for select to authenticated using(person_id=public.current_person_id() or public.manages_scope(scope_id));
create policy entry_read on public.entries for select to authenticated using(person_id=public.current_person_id() or public.manages_scope(scope_id));
create policy version_read on public.entry_versions for select to authenticated using(exists(select 1 from public.entries e where e.id=entry_id and
  (e.person_id=public.current_person_id() or (public.manages_scope(e.scope_id) and e.current_version_id=entry_versions.id))));
create policy pairs_read on public.pair_scores for select to authenticated using(public.manages_scope(scope_id));
create policy matches_read on public.matches for select to authenticated using(public.manages_scope(scope_id) or public.current_person_id() in (person_a,person_b));
create function public.reject_history_change() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'History is append-only'; end $$;
create trigger immutable_versions before update or delete on public.entry_versions for each row execute function public.reject_history_change();
create trigger immutable_labels before update or delete on public.entry_labels for each row execute function public.reject_history_change();
create trigger retain_scores before delete on public.match_scores for each row execute function public.reject_history_change();
create trigger immutable_spend before update or delete on public.ai_spend_ledger for each row execute function public.reject_history_change();
revoke all on function public.current_person_id(),public.manages_scope(uuid),public.belongs_to_scope(uuid),public.can_read_person(uuid),public.reject_history_change() from public;
grant execute on function public.current_person_id(),public.manages_scope(uuid),public.belongs_to_scope(uuid),public.can_read_person(uuid) to authenticated,service_role;
