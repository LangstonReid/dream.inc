-- Keep free-text reasons behind the same consent boundary as contact fields.
-- The private originals retain their existing membership/consent predicates.
alter function public.attendee_intro_matches(uuid) set schema dream_private;
alter function dream_private.attendee_intro_matches(uuid) rename to attendee_intro_matches_unredacted;
alter function public.communicate(uuid,text,jsonb) rename to communicate_unredacted;
alter function public.communicate_unredacted(uuid,text,jsonb) set schema dream_private;

revoke all on function dream_private.attendee_intro_matches_unredacted(uuid),
  dream_private.communicate_unredacted(uuid,text,jsonb) from public,anon,authenticated,service_role;

create function dream_private.private_intro_reason(p_reason text,p_match uuid) returns text
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare result text:=coalesce(p_reason,''); private_value text; at_position int;
begin
  -- Literal, case-insensitive removal avoids interpreting a surname as a regex.
  for private_value in
    select v.value from matches m join people p on p.id in(m.person_a,m.person_b)
    cross join lateral (values(p.last_name),(p.email)) v(value)
    where m.id=p_match and nullif(trim(v.value),'') is not null
  loop
    at_position:=strpos(lower(result),lower(private_value));
    while at_position>0 loop
      result:=overlay(result placing '' from at_position for char_length(private_value));
      at_position:=strpos(lower(result),lower(private_value));
    end loop;
  end loop;
  result:=regexp_replace(result,'[[:alnum:]_.+%-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}','','gi');
  result:=regexp_replace(result,'(https?://|www\.)[^[:space:]]+','','gi');
  result:=regexp_replace(result,'\+?[[:digit:]][[:digit:][:space:]().-]{7,}[[:digit:]]','','g');
  return trim(result);
end $$;
revoke all on function dream_private.private_intro_reason(text,uuid) from public,anon,authenticated,service_role;

create function public.attendee_intro_matches(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
  if auth.role()<>'service_role' or p_actor is null then raise exception 'Access denied'; end if;
  select coalesce(jsonb_agg(case when row->>'unlocked'='true' then row
    else jsonb_set(row,'{explanation}',to_jsonb(dream_private.private_intro_reason(
      row->>'explanation',(row->>'id')::uuid))) end order by position),'[]'::jsonb)
    into result from jsonb_array_elements(dream_private.attendee_intro_matches_unredacted(p_actor))
      with ordinality as items(row,position);
  return result;
end $$;

create function public.communicate(p_actor uuid,p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb; threads jsonb;
begin
  if auth.role()<>'service_role' or p_actor is null then raise exception 'Access denied'; end if;
  result:=dream_private.communicate_unredacted(p_actor,p_action,p_payload);
  if p_action='inbox' then
    select coalesce(jsonb_agg(case when row->>'unlocked'='true' then row
      else jsonb_set(row,'{reason}',to_jsonb(dream_private.private_intro_reason(
        row->>'reason',(row->>'id')::uuid))) end order by position),'[]'::jsonb)
      into threads from jsonb_array_elements(result->'threads') with ordinality as items(row,position);
    result:=jsonb_set(result,'{threads}',threads);
  end if;
  return result;
end $$;
revoke all on function public.attendee_intro_matches(uuid),public.communicate(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.attendee_intro_matches(uuid),public.communicate(uuid,text,jsonb) to service_role;
