-- Keep private application tables behind authenticated, scoped reads and
-- server-authorized writes. Invite RPCs deliberately retain their narrow grants.
do $$
declare t text;
begin
  foreach t in array array[
    'people','organizations','events','scopes','scope_memberships','entries',
    'entry_versions','entry_labels','entry_embeddings','match_scores','pair_scores',
    'matches','scoring_jobs','ai_spend_ledger','label_disagreements',
    'taxonomy_candidates','matching_provider_state'
  ] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon',t);
    execute format('revoke insert,update,delete,truncate,references,trigger on public.%I from authenticated',t);
  end loop;
end $$;

-- A member retains access to their own history. Organizers may read only
-- current, non-deleted entries in scopes they actively manage.
drop policy if exists entry_read on public.entries;
create policy entry_read on public.entries for select to authenticated using(
  person_id=public.current_person_id()
  or (state<>'deleted' and public.manages_scope(scope_id))
);
drop policy if exists version_read on public.entry_versions;
create policy version_read on public.entry_versions for select to authenticated using(
  exists(select 1 from public.entries e where e.id=entry_id and (
    e.person_id=public.current_person_id()
    or (e.state<>'deleted' and public.manages_scope(e.scope_id) and e.current_version_id=entry_versions.id)
  ))
);

-- Being a past participant is not authorization to keep reading community
-- matches after leaving. Active organizers retain their scoped access.
drop policy if exists matches_read on public.matches;
create policy matches_read on public.matches for select to authenticated using(
  public.manages_scope(scope_id)
  or (public.belongs_to_scope(scope_id) and public.current_person_id() in (person_a,person_b))
);
notify pgrst,'reload schema';
