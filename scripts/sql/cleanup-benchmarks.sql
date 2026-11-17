-- Operator-only, transactional fixture removal. Never infers fixtures from prose.
do $cleanup$
begin
perform set_config('lock_timeout','10s',true);
perform set_config('statement_timeout','120s',true);
create temporary table cleanup_orgs on commit drop as
  select id from public.organizations
  where name in ('HOSTED SYNTHETIC CHECK · fictional, disposable','Disposable session verification');
create temporary table cleanup_scopes on commit drop as
  select id from public.scopes where organization_id in(select id from cleanup_orgs);
create temporary table cleanup_people on commit drop as
  select distinct p.id from public.people p join public.scope_memberships sm on sm.person_id=p.id
  where p.email like '%@synthetic.invalid' and p.auth_user_id is null
    and sm.scope_id in(select id from cleanup_scopes);
  if exists(select 1 from public.scope_memberships where scope_id in(select id from cleanup_scopes)
    and person_id not in(select id from cleanup_people))
    or exists(select 1 from public.scope_memberships where person_id in(select id from cleanup_people)
      and scope_id not in(select id from cleanup_scopes))
    or exists(select 1 from public.entries where scope_id in(select id from cleanup_scopes)
      and person_id not in(select id from cleanup_people))
    or exists(select 1 from public.entries where person_id in(select id from cleanup_people)
      and scope_id not in(select id from cleanup_scopes))
    or exists(select 1 from public.organizations where id in(select id from cleanup_orgs)
      and owner_id not in(select id from cleanup_people))
    or exists(select 1 from public.events where organization_id in(select id from cleanup_orgs)
      and owner_id not in(select id from cleanup_people))
    or exists(select 1 from public.matches where scope_id in(select id from cleanup_scopes))
    or exists(select 1 from public.ai_spend_ledger where scope_id in(select id from cleanup_scopes)
      or organization_id in(select id from cleanup_orgs))
    then raise exception 'Fixture isolation could not be proven; nothing removed'; end if;
create temporary table cleanup_before on commit drop as select
 (select count(*) from public.people) people,(select count(*) from public.entries) entries,
 (select count(*) from public.match_scores) match_scores,(select count(*) from public.pair_scores) pair_scores;
create temporary table cleanup_versions on commit drop as select v.id from public.entry_versions v
 join public.entries e on e.id=v.entry_id where e.scope_id in(select id from cleanup_scopes);
-- These locks cover the short transaction; rollback restores trigger state.
alter table public.entry_versions disable trigger immutable_versions;
alter table public.entry_labels disable trigger immutable_labels;
alter table public.match_scores disable trigger retain_scores;
delete from public.pair_scores where scope_id in(select id from cleanup_scopes);
delete from public.match_scores where scope_id in(select id from cleanup_scopes);
delete from public.scoring_jobs where scope_id in(select id from cleanup_scopes);
delete from public.label_disagreements where entry_version_id in(select id from cleanup_versions);
update public.taxonomy_candidates set example_version_ids=array(
 select unnest(example_version_ids) except select id from cleanup_versions)
 where example_version_ids && array(select id from cleanup_versions);
delete from public.entry_embeddings where entry_version_id in(select id from cleanup_versions);
delete from public.entry_labels where entry_version_id in(select id from cleanup_versions);
update public.entries set current_version_id=null where scope_id in(select id from cleanup_scopes);
delete from public.entry_versions where id in(select id from cleanup_versions);
delete from public.entries where scope_id in(select id from cleanup_scopes);
delete from public.scope_memberships where scope_id in(select id from cleanup_scopes);
delete from public.notification_preferences where person_id in(select id from cleanup_people);
delete from public.scopes where id in(select id from cleanup_scopes);
delete from public.events where organization_id in(select id from cleanup_orgs);
delete from public.organizations where id in(select id from cleanup_orgs);
delete from public.people where id in(select id from cleanup_people);
set constraints all immediate;
alter table public.entry_versions enable trigger immutable_versions;
alter table public.entry_labels enable trigger immutable_labels;
alter table public.match_scores enable trigger retain_scores;
raise notice 'Cleanup: %',jsonb_build_object('before',(select to_jsonb(b) from cleanup_before b),
 'after',jsonb_build_object('people',(select count(*) from public.people),
 'entries',(select count(*) from public.entries),'match_scores',(select count(*) from public.match_scores),
 'pair_scores',(select count(*) from public.pair_scores)),
 'removed_people',(select count(*) from cleanup_people)) as report;
end $cleanup$;
