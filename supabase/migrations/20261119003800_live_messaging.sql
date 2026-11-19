-- Extend migration 014, retaining existing message ids/history and the mail outbox.
create table public.conversations(
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.matches(id),
  scope_id uuid not null references public.scopes(id),
  person_a uuid not null references public.people(id),
  person_b uuid not null references public.people(id),
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
alter table public.conversation_messages add column conversation_id uuid references public.conversations(id);
alter table public.conversation_messages add constraint message_new_body_limit check(length(body)<=2000) not valid;
create index messages_conversation_cursor on public.conversation_messages(conversation_id,created_at desc,id desc);
create table public.conversation_reads(
  conversation_id uuid not null references public.conversations(id),
  person_id uuid not null references public.people(id),
  last_read_at timestamptz not null default now(),
  primary key(conversation_id,person_id)
);
alter table public.notification_outbox add column run_after timestamptz not null default now();
alter table public.notification_outbox add column mail jsonb;
alter table public.notification_outbox add column covered_message_id uuid references public.conversation_messages(id);
create table public.notification_log(
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id),
  recipient_person_id uuid not null references public.people(id),
  kind text not null default 'new_message' check(kind='new_message'),
  sent_at timestamptz not null default now(),
  message_id uuid not null references public.conversation_messages(id),
  outbox_id uuid not null unique references public.notification_outbox(id)
);
create index notification_log_cooldown on public.notification_log(conversation_id,recipient_person_id,sent_at desc);

create function dream_private.open_live_conversation() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if new.unlocked_at is not null then
    insert into conversations(match_id,scope_id,person_a,person_b)
      values(new.id,new.scope_id,new.person_a,new.person_b) on conflict(match_id) do nothing;
    update conversation_messages set conversation_id=(select id from conversations where match_id=new.id)
      where match_id=new.id and conversation_id is null;
  end if;
  return new;
end $$;
create trigger open_live_conversation after insert or update of unlocked_at on public.matches
  for each row execute function dream_private.open_live_conversation();
insert into conversations(match_id,scope_id,person_a,person_b)
  select id,scope_id,person_a,person_b from matches where unlocked_at is not null;
update conversation_messages cm set conversation_id=c.id from conversations c where c.match_id=cm.match_id;
update conversations c set last_message_at=x.at from
  (select conversation_id,max(created_at) at from conversation_messages group by conversation_id) x where x.conversation_id=c.id;

create function public.can_read_live_conversation(p_id uuid,p_person uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from conversations c join matches m on m.id=c.match_id
    where c.id=p_id and p_person in(c.person_a,c.person_b) and m.unlocked_at is not null
      and m.blocked_by is null and m.declined_by_a_at is null and m.declined_by_b_at is null
      and (select count(*) from scope_memberships sm where sm.scope_id=c.scope_id
        and sm.person_id in(c.person_a,c.person_b) and sm.left_at is null)=2)
    or exists(select 1 from conversations c join matches m on m.id=c.match_id where c.id=p_id
      and m.anonymized_at is not null and p_person in(c.person_a,c.person_b)
      and exists(select 1 from scope_memberships sm where sm.scope_id=c.scope_id and sm.person_id=p_person and sm.left_at is null))
$$;
revoke all on function public.can_read_live_conversation(uuid,uuid) from public,anon;
grant execute on function public.can_read_live_conversation(uuid,uuid) to authenticated,service_role;
alter table public.conversations enable row level security;
alter table public.conversation_reads enable row level security;
alter table public.notification_log enable row level security;
revoke all on public.conversations,public.conversation_reads,public.notification_log from public,anon,authenticated;
grant all on public.conversations,public.conversation_reads,public.notification_log to service_role;
grant select on public.conversations,public.conversation_messages,public.conversation_reads to authenticated;
create policy conversation_participants on public.conversations for select to authenticated
  using(public.can_read_live_conversation(id,public.current_person_id()));
create policy message_participants on public.conversation_messages for select to authenticated
  using(public.can_read_live_conversation(conversation_id,public.current_person_id()));
create policy own_conversation_reads on public.conversation_reads for select to authenticated
  using(person_id=public.current_person_id() and public.can_read_live_conversation(conversation_id,person_id));
-- Stable requested projection; realtime subscribes to the migration-014 base table.
create view public.messages with(security_invoker=true) as select id,conversation_id,sender_id as sender_person_id,body,created_at
  from public.conversation_messages;
grant select on public.messages to authenticated,service_role;

create function public.live_conversation(p_actor uuid,p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
#variable_conflict use_column
declare c conversations; msg conversation_messages; original conversation_messages; body_text text; cursor_row conversation_messages;
  result jsonb; next_id uuid; lim int:=50;
begin
  if auth.role()<>'service_role' or p_actor is null then raise exception 'Access denied'; end if;
  if p_action='conversations' then
    return coalesce((select jsonb_agg(jsonb_build_object(
      'id',c.id,'matchId',c.match_id,'personId',p.id,'name',coalesce(nullif(concat_ws(' ',p.first_name,p.last_name),''),nullif(p.display_name,''),'Former member'),
      'eventId',e.legacy_id,'eventName',s.name,'host',coalesce(nullif(concat_ws(' ',host.first_name,host.last_name),''),host.display_name,'Your host'),
      'reason',coalesce(m.intro_text,'Your host introduced you.'),'dream',dv.accepted_text,'give',gv.accepted_text,
      'accepted',true,'unlocked',m.anonymized_at is null,'blocked',m.anonymized_at is not null,'declined',false,'messages','[]'::jsonb,'notifications','[]'::jsonb,
      'lastMessageAt',c.last_message_at,
      'lastPreview',(select left(cm.body,140) from conversation_messages cm where cm.conversation_id=c.id order by cm.created_at desc,cm.id desc limit 1),
      'unread',(select count(*) from conversation_messages cm where cm.conversation_id=c.id and cm.sender_id<>p_actor
        and cm.created_at>coalesce(r.last_read_at,'-infinity'::timestamptz))
    ) order by c.last_message_at desc,c.id desc)
    from conversations c join matches m on m.id=c.match_id join scopes s on s.id=c.scope_id
    left join events e on e.id=s.event_id left join people host on host.id=e.owner_id
    join people p on p.id=case when c.person_a=p_actor then c.person_b else c.person_a end
    left join entry_versions dv on dv.id=m.matched_dream_version_id left join entry_versions gv on gv.id=m.matched_give_version_id
    left join conversation_reads r on r.conversation_id=c.id and r.person_id=p_actor
    where can_read_live_conversation(c.id,p_actor)),'[]'::jsonb);
  end if;
  select * into c from conversations where id=(p_payload->>'conversationId')::uuid;
  if c.id is null or not can_read_live_conversation(c.id,p_actor) then raise exception 'Access denied'; end if;
  if p_action='messages' then
    if p_payload->>'cursor' is not null then
      select * into cursor_row from conversation_messages where id=(p_payload->>'cursor')::uuid and conversation_id=c.id;
      if cursor_row.id is null then raise exception 'Invalid message cursor'; end if;
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'clientId',x.client_id,'from',case when x.sender_id=p_actor then 'me' else 'them' end,
      'text',x.body,'at',x.created_at) order by x.created_at,x.id),'[]'::jsonb) into result
      from (select * from conversation_messages where conversation_id=c.id and
        (cursor_row.id is null or (created_at,id)<(cursor_row.created_at,cursor_row.id))
        order by created_at desc,id desc limit lim) x;
    if jsonb_array_length(result)=lim then next_id:=(result->0->>'id')::uuid; end if;
    return jsonb_build_object('messages',result,'nextCursor',next_id);
  end if;
  if p_action='mark-read' then
    -- Never let a client supply a future read time or mark an unseen message.
    select * into msg from conversation_messages where conversation_id=c.id and id=(p_payload->>'messageId')::uuid;
    if msg.id is not null then
      insert into conversation_reads(conversation_id,person_id,last_read_at) values(c.id,p_actor,msg.created_at)
        on conflict(conversation_id,person_id) do update set last_read_at=greatest(conversation_reads.last_read_at,excluded.last_read_at);
    end if;
    return '{}'::jsonb;
  end if;
  if p_action<>'send' then raise exception 'Unknown conversation action'; end if;
  -- Serialize with consent/block transitions, then revalidate after taking the lock.
  perform 1 from matches where id=c.match_id for update;
  if not can_read_live_conversation(c.id,p_actor) or exists(select 1 from matches where id=c.match_id and anonymized_at is not null)
    then raise exception 'Access denied'; end if;
  body_text:=btrim(regexp_replace(coalesce(p_payload->>'text',''),'<[^>]*>','','g'));
  if length(body_text) not between 1 and 2000 then raise exception 'Messages must contain 1 to 2000 characters'; end if;
  select * into original from conversation_messages where sender_id=p_actor and client_id=(p_payload->>'clientId')::uuid;
  if original.id is not null then
    if original.conversation_id<>c.id or original.body<>body_text then raise exception 'Message retry does not match original'; end if;
    return jsonb_build_object('id',original.id,'clientId',original.client_id,'from','me','text',original.body,'at',original.created_at);
  end if;
  if (select count(*) from conversation_messages where conversation_id=c.id and sender_id=p_actor and created_at>now()-interval '1 hour')>=30
    then raise exception 'You have sent 30 messages in this conversation. Please try again later.' using errcode='P0429'; end if;
  insert into conversation_messages(match_id,conversation_id,sender_id,client_id,body)
    values(c.match_id,c.id,p_actor,(p_payload->>'clientId')::uuid,body_text) returning * into msg;
  update conversations set last_message_at=msg.created_at where id=c.id;
  insert into notification_outbox(person_id,match_id,message_id,kind,dedupe_key,run_after)
    select case when c.person_a=p_actor then c.person_b else c.person_a end,c.match_id,msg.id,'message',msg.id::text||':message',msg.created_at+interval '10 minutes'
    from notification_preferences p where p.person_id=case when c.person_a=p_actor then c.person_b else c.person_a end and p.email_messages;
  return jsonb_build_object('id',msg.id,'clientId',msg.client_id,'from','me','text',msg.body,'at',msg.created_at);
end $$;
revoke all on function public.live_conversation(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.live_conversation(uuid,text,jsonb) to service_role;

-- Older clients also use the guarded send path; keep legacy response shape.
alter function public.communicate(uuid,text,jsonb) rename to communicate_before_phase8;
create function public.communicate(p_actor uuid,p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare conv uuid; result jsonb;
begin
  if auth.role()<>'service_role' or p_actor is null then raise exception 'Access denied'; end if;
  if p_action='send' then
    select id into conv from conversations where match_id=(p_payload->>'matchId')::uuid;
    if conv is null then raise exception 'Both members must consent before messaging'; end if;
    result:=live_conversation(p_actor,'send',p_payload||jsonb_build_object('conversationId',conv));
    return result;
  end if;
  return communicate_before_phase8(p_actor,p_action,p_payload);
end $$;
revoke all on function public.communicate_before_phase8(uuid,text,jsonb),public.communicate(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.communicate(uuid,text,jsonb) to service_role;

create function public.claim_live_notifications(p_messages boolean) returns setof public.notification_outbox
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  update notification_outbox set status='failed',failure='Submission outcome unknown; automatic retry stopped'
    where status in ('sending','failed','pending') and first_attempt_at<now()-interval '23 hours';
  return query with pending as (
    select n.id from notification_outbox n join matches m on m.id=n.match_id
    where (n.kind='message')=p_messages and n.attempts<3 and n.retry_at<=now() and n.run_after<=now()
      and (n.first_attempt_at is null or n.first_attempt_at>now()-interval '23 hours')
      and (n.status in ('pending','failed') or (n.status='sending' and n.locked_at<now()-interval '2 minutes'))
      and (n.kind='message' or m.intro_text is not null)
    order by n.created_at,n.id for update of n skip locked limit 5
  ) update notification_outbox n set status='sending',locked_at=clock_timestamp(),attempts=attempts+1,
      first_attempt_at=coalesce(n.first_attempt_at,now())
    from pending where n.id=pending.id returning n.*;
end $$;
-- The already-published old worker must not consume the new nudge payloads.
create or replace function public.claim_notifications() returns setof public.notification_outbox
language sql security definer set search_path=public,pg_temp as $$
  select * from public.claim_live_notifications(false)
$$;
create function public.claim_message_notifications() returns setof public.notification_outbox
language sql security definer set search_path=public,pg_temp as $$
  select * from public.claim_live_notifications(true)
$$;
revoke all on function public.claim_live_notifications(boolean),public.claim_message_notifications() from public,anon,authenticated;
grant execute on function public.claim_message_notifications() to service_role;

create function public.prepare_message_nudge(p_id uuid,p_locked_at timestamptz) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare n notification_outbox; c conversations; newest conversation_messages; covered conversation_messages;
  last_sent timestamptz; unread_count int; answer jsonb;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  -- Conversation lock precedes outbox lock in every nudge preparation.
  select cv.* into c from conversations cv join notification_outbox o on o.match_id=cv.match_id where o.id=p_id;
  if c.id is null then return null; end if;
  perform 1 from conversations where id=c.id for update;
  select * into n from notification_outbox where id=p_id and kind='message' and status='sending' and locked_at=p_locked_at for update;
  if n.id is null then return null; end if;
  if not can_read_live_conversation(c.id,n.person_id) or
    not exists(select 1 from notification_preferences where person_id=n.person_id and email_messages) then
    perform finish_notification(n.id,n.locked_at,'cancelled','Conversation closed or email disabled',null); return null;
  end if;
  if n.mail is not null then return jsonb_build_object('mail',n.mail); end if;
  -- An ambiguous submission owns the recipient slot until settled, never send a second payload in parallel.
  if exists(select 1 from notification_outbox o where o.match_id=n.match_id and o.person_id=n.person_id
    and o.kind='message' and o.id<>n.id and o.covered_message_id is not null and o.status in('sending','failed','pending')) then
    update notification_outbox set status='pending',attempts=greatest(0,attempts-1),first_attempt_at=null,
      run_after=now()+interval '2 minutes' where id=n.id; return null;
  end if;
  select cm.* into covered from notification_log l join conversation_messages cm on cm.id=l.message_id
    where l.conversation_id=c.id and l.recipient_person_id=n.person_id order by l.sent_at desc limit 1;
  select * into newest from conversation_messages cm where cm.conversation_id=c.id and cm.sender_id<>n.person_id
    and cm.created_at>coalesce((select last_read_at from conversation_reads where conversation_id=c.id and person_id=n.person_id),'-infinity'::timestamptz)
    and (covered.id is null or (cm.created_at,cm.id)>(covered.created_at,covered.id))
    order by cm.created_at desc,cm.id desc limit 1;
  if newest.id is null then
    perform finish_notification(n.id,n.locked_at,'cancelled','Messages already read or covered',null); return null;
  end if;
  select max(sent_at) into last_sent from notification_log where conversation_id=c.id and recipient_person_id=n.person_id;
  if last_sent>now()-interval '60 minutes' then
    update notification_outbox set status='pending',attempts=greatest(0,attempts-1),first_attempt_at=null,
      run_after=last_sent+interval '60 minutes' where id=n.id; return null;
  end if;
  select count(*) into unread_count from conversation_messages cm where cm.conversation_id=c.id and cm.sender_id<>n.person_id
    and cm.created_at>coalesce((select last_read_at from conversation_reads where conversation_id=c.id and person_id=n.person_id),'-infinity'::timestamptz)
    and (covered.id is null or (cm.created_at,cm.id)>(covered.created_at,covered.id));
  select jsonb_build_object('to',recipient.email,'sender',sender.first_name,
    'host',coalesce(nullif(concat_ws(' ',host.first_name,host.last_name),''),host.display_name,'Your host'),
    'replyTo',host.email,'conversationId',c.id,'preview',left(newest.body,140),'count',unread_count) into answer
    from people recipient join people sender on sender.id=newest.sender_id
    join scopes s on s.id=c.scope_id join events e on e.id=s.event_id join people host on host.id=e.owner_id
    where recipient.id=n.person_id and recipient.auth_user_id is not null and sender.auth_user_id is not null;
  if answer is null then
    perform finish_notification(n.id,n.locked_at,'cancelled','Recipient unavailable',null); return null;
  end if;
  update notification_outbox set covered_message_id=newest.id where id=n.id;
  return jsonb_build_object('context',answer);
end $$;
create function public.save_message_nudge_mail(p_id uuid,p_locked_at timestamptz,p_mail jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare saved jsonb;
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  update notification_outbox set mail=coalesce(mail,p_mail) where id=p_id and locked_at=p_locked_at
    and status='sending' and covered_message_id is not null returning mail into saved;
  return saved;
end $$;
alter function public.finish_notification(uuid,timestamptz,text,text,text) rename to finish_notification_before_phase8;
create function public.finish_notification(p_id uuid,p_locked_at timestamptz,p_status text,p_failure text,p_provider_id text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.role()<>'service_role' then raise exception 'Access denied'; end if;
  perform finish_notification_before_phase8(p_id,p_locked_at,p_status,p_failure,p_provider_id);
  insert into notification_log(conversation_id,recipient_person_id,message_id,outbox_id)
    select c.id,n.person_id,n.covered_message_id,n.id from notification_outbox n join conversations c on c.match_id=n.match_id
    where n.id=p_id and n.locked_at=p_locked_at and n.kind='message' and n.status='submitted' and n.covered_message_id is not null
    on conflict(outbox_id) do nothing;
end $$;
revoke all on function public.prepare_message_nudge(uuid,timestamptz),public.save_message_nudge_mail(uuid,timestamptz,jsonb),
  public.finish_notification_before_phase8(uuid,timestamptz,text,text,text),public.finish_notification(uuid,timestamptz,text,text,text)
  from public,anon,authenticated;
grant execute on function public.prepare_message_nudge(uuid,timestamptz),public.save_message_nudge_mail(uuid,timestamptz,jsonb),
  public.finish_notification(uuid,timestamptz,text,text,text) to service_role;

create function dream_private.redact_live_messages() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if old.auth_user_id is not null and new.auth_user_id is null then
    update conversation_messages set body='Message removed' where sender_id=new.id;
    update notification_outbox set mail=null,status=case when status in('pending','failed','sending') then 'cancelled' else status end
      where match_id in(select match_id from conversations where new.id in(person_a,person_b)) and kind='message';
    delete from conversation_reads where person_id=new.id;
  end if;
  return new;
end $$;
create trigger redact_live_messages after update of auth_user_id on public.people
  for each row execute function dream_private.redact_live_messages();
-- Retain the conversation while preserving the rest of verified account erasure.
-- No live data is erased by this migration; these replacements apply on a future,
-- explicitly requested account deletion.
do $$
declare definition text; old_outbox text:=$old$delete from notification_outbox where person_id=p_person or match_id in(
   select id from matches where p_person in(person_a,person_b));$old$;
old_messages text:=$old$delete from conversation_messages where sender_id=p_person or match_id in(
   select id from matches where p_person in(person_a,person_b));$old$;
begin
  select pg_get_functiondef('dream_private.erase_person_history(uuid)'::regprocedure) into definition;
  if position(old_outbox in definition)=0 or position(old_messages in definition)=0 then raise exception 'Unexpected erasure definition'; end if;
  definition:=replace(definition,old_outbox,$new$update notification_outbox set mail=null,
    status=case when status in('pending','sending','failed') then 'cancelled' else status end,failure=null
    where person_id=p_person or match_id in(select id from matches where p_person in(person_a,person_b));$new$);
  definition:=replace(definition,old_messages,$new$update conversation_messages set body='Message removed' where sender_id=p_person;$new$);
  execute definition;
end $$;
revoke all on function dream_private.redact_live_messages(),dream_private.open_live_conversation() from public,anon,authenticated,service_role;
do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='conversation_messages' and schemaname='public') then
      alter publication supabase_realtime add table public.conversation_messages;
    end if;
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='conversations' and schemaname='public') then
      alter publication supabase_realtime add table public.conversations;
    end if;
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='conversation_reads' and schemaname='public') then
      alter publication supabase_realtime add table public.conversation_reads;
    end if;
  end if;
end $$;
notify pgrst,'reload schema';
