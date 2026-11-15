-- PostgreSQL does not automatically index the referencing side of a foreign
-- key. The current-version lookup is used on every score write and join.
create unique index entries_current_version_lookup on public.entries(current_version_id) where current_version_id is not null;
create index entries_scope_person on public.entries(scope_id,person_id,state);
create index scores_current_scope on public.match_scores(scope_id,dream_version_id,give_version_id) where status='current';
create index membership_live_scope on public.scope_memberships(scope_id,person_id) where left_at is null and onboarding_completed_at is not null;
