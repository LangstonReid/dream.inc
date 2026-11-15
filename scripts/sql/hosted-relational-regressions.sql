-- Operator replaces the UUID token with the completed isolated test scope.
-- The subtransaction rolls back every temporary change, including versions.
do $regressions$
declare
 sc uuid:='__TEST_SCOPE__'; actor uuid; ev uuid:=gen_random_uuid();
 d entries; v entry_versions; labels jsonb; original_slots jsonb;
 full_vector text; counterpart_vector text; space text; overview jsonb;
 started timestamptz; candidate_ms numeric; organizer_ms numeric; candidate_count int;
begin
 begin
  select owner_id into actor from organizations where id=(select organization_id from scopes where id=sc);
  if actor is null then raise exception 'Synthetic scope not found'; end if;
  if not exists(select 1 from organizations o join scopes s on s.organization_id=o.id
    where s.id=sc and o.name like 'HOSTED SYNTHETIC CHECK%') then raise exception 'Not a synthetic scope'; end if;
  update scopes set active=true where id=sc;
  update scope_memberships set left_at=null where scope_id=sc;
  update entries set state='active' where scope_id=sc;
  insert into events(id,legacy_id,organization_id,owner_id,token,name)
    select ev,'hosted-privacy-regression',organization_id,actor,ev::text,'Ephemeral privacy regression'
    from scopes where id=sc;
  update scopes set event_id=ev where id=sc;
  overview:=room_preview('hosted-privacy-regression');
  if jsonb_array_length(overview)=0 then raise exception 'Preview unexpectedly empty'; end if;
  if exists(select 1 from jsonb_array_elements(overview) item
    where (select array_agg(k order by k) from jsonb_object_keys(item) k)<>array['prescore','summary']
      or item->>'summary' !~ '^Offers [a-z ]+ related to [a-z ]+\.$'
      or item::text like '%@%') then raise exception 'Preview exposed unexpected fields'; end if;
  if exists(select 1 from people p join scope_memberships m on m.person_id=p.id
    where m.scope_id=sc and (overview::text like '%'||p.id::text||'%'
      or overview::text like '%'||p.email||'%' or (p.display_name<>'' and overview::text like '%'||p.display_name||'%'))) then
    raise exception 'Preview exposed identity'; end if;

  select * into d from entries where scope_id=sc and person_id=actor and side='dream' order by position limit 1;
  perform * from candidate_gives(d.current_version_id,15);
  started:=clock_timestamp();
  select count(*) into candidate_count from candidate_gives(d.current_version_id,15);
  candidate_ms:=extract(epoch from clock_timestamp()-started)*1000;
  if candidate_count=0 or candidate_ms>=50 then raise exception 'Hosted Stage A assertion failed: % ms, % candidates',candidate_ms,candidate_count; end if;
  update pair_scores set status='new' where scope_id=sc;
  started:=clock_timestamp();
  perform * from pair_scores where scope_id=sc and status in ('new','seen') and headline_score>=50 order by headline_score desc limit 200;
  organizer_ms:=extract(epoch from clock_timestamp()-started)*1000;
  if organizer_ms>=200 then raise exception 'Hosted organizer ranking assertion failed: % ms',organizer_ms; end if;
  select * into v from entry_versions where id=d.current_version_id;
  original_slots:=v.slots;
  select to_jsonb(l)-'entry_version_id' into labels from entry_labels l where entry_version_id=v.id;
  select embedding::text,embedding_space into full_vector,space from entry_embeddings where entry_version_id=v.id and kind='full';
  select embedding::text into counterpart_vector from entry_embeddings where entry_version_id=v.id and kind='counterpart';
  if exists(select 1 from scoring_jobs where scope_id=sc and status in ('queued','running')) then raise exception 'Fixture has unfinished jobs'; end if;
  perform save_entry(actor,sc,'dream',d.position::smallint,
    original_slots||'{"done_when":{"value":"A concrete result next month","source":"typed"}}'::jsonb,
    v.template_id,v.raw_text,v.accepted_text,labels,full_vector,counterpart_vector,space);
  if (select count(*) from scoring_jobs where entry_id=d.id and status='queued')<>0 then raise exception 'done_when queued scoring'; end if;
  labels:=jsonb_set(labels,'{who_tags}','["designer"]'::jsonb);
  labels:=jsonb_set(labels,'{matching_fingerprint}',to_jsonb(encode(extensions.digest((labels->>'matching_fingerprint')||'designer','sha256'),'hex')));
  perform save_entry(actor,sc,'dream',d.position::smallint,
    original_slots||'{"who":{"value":"designer","source":"typed"}}'::jsonb,
    v.template_id,v.raw_text,v.accepted_text,labels,full_vector,counterpart_vector,space);
  if (select count(*) from scoring_jobs where entry_id=d.id and status='queued')<>1 then raise exception 'who did not queue exactly one job'; end if;
  raise exception using errcode='ZX001',message='rollback successful regression fixture';
 exception when sqlstate 'ZX001' then null;
 end;
 update scopes s set labels=s.labels||jsonb_build_object('verification_metrics',
   jsonb_build_object('candidateMs',candidate_ms,'organizerMs',organizer_ms,'candidateCount',candidate_count)) where id=sc;
 raise notice 'PASS: hosted preview contains no PII; done_when queues zero; who queues exactly one; temporary changes rolled back.';
end $regressions$;
