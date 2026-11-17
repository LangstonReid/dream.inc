-- Ordinary entry deletion still retains history. Verified account erasure is
-- a narrow exception to append-only history, executed by the function owner.
alter table public.matches alter column matched_dream_version_id drop not null;
alter table public.matches alter column matched_give_version_id drop not null;
alter table public.matches alter column accepted_by_organizer_id drop not null;
alter table public.matches add column anonymized_at timestamptz;

create or replace function public.reject_history_change() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
 if tg_op='DELETE' and current_setting('dream.erasing_person',true) is not null
   and current_setting('dream.erasing_person',true)<>''
   and current_user=(select pg_get_userbyid(relowner) from pg_class where oid=tg_relid)
 then
   if tg_table_name='entry_versions' then
     if exists(select 1 from entries where id=old.entry_id
       and person_id=current_setting('dream.erasing_person')::uuid) then return old; end if;
   elsif tg_table_name='entry_labels' then
     if exists(select 1 from entry_versions v join entries e on e.id=v.entry_id
       where v.id=old.entry_version_id and e.person_id=current_setting('dream.erasing_person')::uuid) then return old; end if;
   elsif tg_table_name='match_scores' then
     if exists(select 1 from entry_versions v join entries e on e.id=v.entry_id
       where v.id in(old.dream_version_id,old.give_version_id) and e.person_id=current_setting('dream.erasing_person')::uuid) then return old; end if;
   end if;
 end if;
 raise exception 'History is append-only';
end $$;

create schema if not exists dream_private;
revoke all on schema dream_private from public,anon,authenticated,service_role;
create function dream_private.erase_person_history(p_person uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare versions uuid[]; previous_flag text:=current_setting('dream.erasing_person',true);
begin
 perform 1 from people where id=p_person for update;
 if not found then raise exception 'Person not found'; end if;
 if exists(select 1 from events where owner_id=p_person)
   or exists(select 1 from organizations where owner_id=p_person)
   then raise exception 'Transfer organization ownership before deleting this account.'; end if;
 perform 1 from entries where person_id=p_person for update;
 select coalesce(array_agg(v.id),'{}'::uuid[]) into versions
   from entry_versions v join entries e on e.id=v.entry_id where e.person_id=p_person;
 perform set_config('dream.erasing_person',p_person::text,true);
 -- Free-text introductions and conversations may identify the erased member.
 delete from notification_outbox where person_id=p_person or match_id in(
   select id from matches where p_person in(person_a,person_b));
 delete from conversation_messages where sender_id=p_person or match_id in(
   select id from matches where p_person in(person_a,person_b));
 delete from communication_reports where reporter_id=p_person or match_id in(
   select id from matches where p_person in(person_a,person_b));
 update communication_reports set resolved_by=null where resolved_by=p_person;
 delete from notification_preferences where person_id=p_person;
 update matches set matched_dream_version_id=null,matched_give_version_id=null,
   intro_text=null,outcome_note=null,accepted_by_organizer_id=null,moderation_note=null,
   blocked_by=coalesce(blocked_by,p_person),unlocked_at=null,anonymized_at=now()
   where p_person in(person_a,person_b) or matched_dream_version_id=any(versions)
     or matched_give_version_id=any(versions);
 update matches set accepted_by_organizer_id=null where accepted_by_organizer_id=p_person;
 delete from pair_scores where p_person in(person_a,person_b)
   or best_ab_score_id in(select id from match_scores where dream_version_id=any(versions) or give_version_id=any(versions))
   or best_ba_score_id in(select id from match_scores where dream_version_id=any(versions) or give_version_id=any(versions));
 delete from match_scores where dream_version_id=any(versions) or give_version_id=any(versions);
 delete from scoring_jobs where entry_id in(select id from entries where person_id=p_person);
 delete from label_disagreements where entry_version_id=any(versions);
 update taxonomy_candidates set example_version_ids=array(
   select unnest(example_version_ids) except select unnest(versions))
   where example_version_ids && versions;
 delete from taxonomy_candidates where cardinality(example_version_ids)=0;
 delete from entry_embeddings where entry_version_id=any(versions);
 delete from entry_labels where entry_version_id=any(versions);
 update entries set current_version_id=null where person_id=p_person;
 delete from entry_versions where id=any(versions);
 delete from entries where person_id=p_person;
 delete from scope_memberships where person_id=p_person;
 perform set_config('dream.erasing_person',coalesce(previous_flag,''),true);
end $$;
revoke all on function dream_private.erase_person_history(uuid) from public,anon,authenticated,service_role;

create or replace function public.dream_delete_account() returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare person uuid:=public.current_person_id(); account_user uuid:=auth.uid();
begin
 if account_user is null or person is null then raise exception 'Sign in first'; end if;
 perform dream_private.erase_person_history(person);
 -- Keep a non-identifying tombstone only to retain anonymous match outcomes.
 update people set email=id::text||'@deleted.invalid',auth_user_id=null,
   first_name='',last_name='',display_name='',phone=null,account_settings='{}',preferences='{}'
   where id=person;
 delete from capture_archive.dream_memberships a where a.user_id=account_user;
 delete from capture_archive.dream_preferences a where a.user_id=account_user;
 delete from capture_archive.dream_profiles a where a.id=account_user;
 delete from auth.users where id=account_user;
end $$;
revoke all on function public.dream_delete_account() from public,anon;
grant execute on function public.dream_delete_account() to authenticated;
notify pgrst,'reload schema';
