alter table public.entry_labels alter column proof_strength drop not null;
alter table public.scopes add column matching_paused boolean not null default false;

-- Pause/recover individual scopes without stopping other communities.
create or replace function public.claim_scoring_job_unchecked() returns setof public.scoring_jobs
language plpgsql set search_path='' as $$
begin
 update public.scoring_jobs set status=case when attempts>=3 then 'failed' else 'queued' end,
 locked_at=null,lease_token=null,error='worker lease expired'
 where status='running' and locked_at<now()-interval '5 minutes';
 return query update public.scoring_jobs set status='running',locked_at=now(),attempts=attempts+1,lease_token=gen_random_uuid()
 where id=(select j.id from public.scoring_jobs j join public.scopes s on s.id=j.scope_id
  where j.status='queued' and j.run_after<=now() and j.attempts<3 and not s.matching_paused
  order by j.run_after,j.id for update of j skip locked limit 1)
 returning *;
end $$;

-- A relabel is a new immutable version. Its text and both embeddings are copied,
-- never regenerated. The expected-version check protects concurrent edits.
create function public.relabel_entry(p_entry uuid,p_expected uuid,p_labels jsonb) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare ent entries; old entry_versions; ver uuid:=gen_random_uuid();
begin
 if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
 select * into ent from entries where id=p_entry and state<>'deleted' for update;
 if ent.id is null or ent.current_version_id is distinct from p_expected then raise exception 'Entry changed; retry relabel'; end if;
 if (select count(*) from entry_embeddings where entry_version_id=p_expected)<>2 then raise exception 'Missing embeddings'; end if;
 if ent.side='dream' and p_labels->>'proof_strength' is not null then raise exception 'Dream proof_strength must be null'; end if;
 select * into old from entry_versions where id=p_expected;
 insert into entry_versions select (jsonb_populate_record(null::entry_versions,
  to_jsonb(old)||jsonb_build_object('id',ver,'created_at',now()))).*;
 insert into entry_labels select (jsonb_populate_record(null::entry_labels,
  p_labels||jsonb_build_object('entry_version_id',ver,'created_at',now()))).*;
 insert into entry_embeddings(entry_version_id,kind,embedding,embedding_space)
  select ver,kind,embedding,embedding_space from entry_embeddings where entry_version_id=p_expected;
 update entries set current_version_id=ver,updated_at=now() where id=ent.id;
 update match_scores set status='superseded' where status='current'
  and (dream_version_id=p_expected or give_version_id=p_expected);
 update pair_scores set status='stale',updated_at=now() where scope_id=ent.scope_id
  and ent.person_id in(person_a,person_b) and status in('new','seen','stale');
 perform enqueue_scoring('score_entry',ent.id,ent.scope_id,'entry relabeled',0);
 return ver;
end $$;
revoke all on function public.relabel_entry(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.relabel_entry(uuid,uuid,jsonb) to service_role;

-- Existing category, modality, tag, semantic and proof coefficients are
-- unchanged. A distinct raw-tag component gives half the domain-tag credit:
-- 0.5 * 15 * exact normalized raw-tag Jaccard overlap, capped at 7.5.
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
   public.jaccard(d.tags_raw,gl.tags_raw)*7.5 as raw_tags,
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
   and exists(select 1 from public.scope_memberships sm where sm.person_id=g.person_id and sm.scope_id=g.scope_id
    and sm.left_at is null and sm.onboarding_completed_at is not null)
 ), calculated as (
  select g.*,greatest(0,least(100,round((fit+who+context+domain+raw_tags+semantic)*
   case proof_strength when 0 then .7 when 1 then .85 when 2 then 1 when 3 then 1.05 else 1 end+
   case when urgency='this_month' and (capacity_n is null or capacity_used<capacity_n) then 5 else 0 end)))::int score
  from gated g
 )
 select e.current_version_id,c.person_id,c.score,
  jsonb_build_object('fit',c.fit,'who',c.who,'context',c.context,'domain',c.domain,
   'raw_tags',c.raw_tags,'semantic',c.semantic,'mirror',c.mirror)
 from calculated c join public.entries e on e.id=c.id order by c.score desc,e.current_version_id
$$;

-- At least forty NEW specialized roles, plus requested common aliases.
insert into public.taxonomy_terms(id,kind,canonical,synonyms)
select 'role-'||replace(x,'_','-'),'role',replace(x,'_',' '),array[x,replace(x,'_',' ')]
from unnest(string_to_array(
'angel_investor,seed_fund,recruiter,hiring_manager,designer,photographer,trainer,mentor,founder,student_founder,educator,studio_manager,ceramics_instructor,potter,running_coach,running_partner,documentary_filmmaker,student_filmmaker,museum_educator,language_tutor,sql_instructor,data_analyst,dental_practice_owner,dental_network_manager,accessibility_specialist,volunteer_coordinator,coastal_cleanup_organizer,bookstore_owner,reading_club_organizer,scholarship_advisor,scholarship_researcher,grant_writer,grant_maker,seed_investor,preseed_investor,education_founder,climate_founder,nonprofit_founder,technical_cofounder,community_translator,spanish_translator,bilingual_volunteer,event_host,talk_organizer,workshop_host,art_studio_owner,community_gardener,garden_documentarian,food_pantry_coordinator,usability_tester,prototype_reviewer,pricing_advisor,freelance_designer,consulting_founder,business_mentor,student_volunteer,first_generation_student,beginner_runner,beginner_analyst,community_librarian,makerspace_manager,fitness_instructor,documentary_editor,audio_producer,language_learning_founder,school_counselor,education_researcher,dental_software_founder',',')) x
on conflict(id) do update set synonyms=(select array_agg(distinct s) from unnest(taxonomy_terms.synonyms||excluded.synonyms) s);
insert into public.taxonomy_terms(id,kind,canonical,synonyms)
select 'domain-'||replace(x,'_','-'),'domain',replace(x,'_',' '),array[x,replace(x,'_',' ')]
from unnest(string_to_array(
'fitness,running,ceramics,documentary,consulting,accessibility,volunteering,coastal_cleanup,urban_gardening,scholarship_access,student_scholarships,dental_clinics,appointment_reminders,language_learning,audio_guides,museum_education,reading_clubs,independent_bookstores,food_pantries,community_translation,spanish_translation,ten_k_training,beginner_running,ceramics_workshops,studio_sharing,founder_speaking,accessible_education,accessible_software,education_fundraising,climate_analytics,retention_dashboards,sql_training,design_pricing,fixed_scope_design,prototype_testing,student_usability,volunteer_recruitment,community_outreach,nonprofit_apps,garden_photography,oral_history,first_generation_education,scholarship_discovery,seed_funding,bootstrapped_consulting,community_workshops,student_service,product_accessibility,documentary_photography,museum_audio,nonprofit_translation,community_reading,coastal_conservation,ceramic_arts,accessible_language_learning,climate_data_careers,dental_software,founder_mentoring,education_pilots,local_fitness,public_speaking,community_arts',',')) x
on conflict(id) do update set synonyms=(select array_agg(distinct s) from unnest(taxonomy_terms.synonyms||excluded.synonyms) s);
notify pgrst,'reload schema';
