-- Read-only verification of the deployed private-table access boundary.
select count(*)::int as protected_tables,
  bool_and(c.relrowsecurity) as rls_enabled,
  bool_and(not has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE')) as anonymous_denied,
  bool_and(not has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE')) as direct_writes_denied
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in (
  'people','organizations','events','scopes','scope_memberships','entries',
  'entry_versions','entry_labels','entry_embeddings','match_scores','pair_scores',
  'matches','scoring_jobs','ai_spend_ledger','label_disagreements',
  'taxonomy_candidates','matching_provider_state'
);
