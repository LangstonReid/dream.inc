-- Organizer-only read projection. Consent and delivery state remain untouched.
create function public.organizer_match_cards(p_actor uuid,p_scope uuid,p_band integer default 60)
returns setof jsonb language plpgsql stable security definer set search_path='' as $$
declare band integer; saved text;
begin
  if auth.role()<>'service_role' or p_actor is null then raise exception 'Access denied'; end if;
  if not exists(select 1 from public.scope_memberships where person_id=p_actor and scope_id=p_scope
    and role in ('organizer','host') and left_at is null) then raise exception 'Organizer access required'; end if;
  if p_band is null or p_band not in (50,60,75) then raise exception 'Strictness must be 50, 60 or 75'; end if;
  select e.presentation->>'strictness' into saved from public.scopes s join public.events e on e.id=s.event_id where s.id=p_scope;
  if saved is not null and saved not in ('50','60','75') then raise exception 'Invalid saved event strictness'; end if;
  band:=coalesce(saved::integer,p_band);
  return query
  with ranked as (
    select p.*,row_number() over(order by p.headline_score desc,p.person_a,p.person_b) position
    from public.pair_scores p
    where p.scope_id=p_scope and p.status in ('new','seen')
      and not exists(select 1 from public.matches m where m.scope_id=p.scope_id and m.person_a=p.person_a and m.person_b=p.person_b)
  ), cards as (
    select to_jsonb(r)-'position'||jsonb_build_object('organizer_status','Suggested','filled',r.headline_score<band) card,
      r.headline_score score,r.person_a a,r.person_b b
    from ranked r where r.headline_score>=band or r.position<=3
    union all
    select to_jsonb(p)||jsonb_build_object('organizer_status',
      case when m.declined_by_a_at is not null or m.declined_by_b_at is not null or p.status='skipped' then 'Passed'
        when m.unlocked_at is not null then 'Introduced'
        when m.accepted_by_a_at is not null or m.accepted_by_b_at is not null then 'One said yes'
        when m.id is not null then 'Intro sent'
        else 'Passed' end,'filled',false,'match_id',m.id),
      p.headline_score,p.person_a,p.person_b
    from public.pair_scores p left join public.matches m
      on m.scope_id=p.scope_id and m.person_a=p.person_a and m.person_b=p.person_b
    where p.scope_id=p_scope and (m.id is not null or p.status='skipped')
  )
  select card from cards order by score desc,a,b;
end $$;
revoke all on function public.organizer_match_cards(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.organizer_match_cards(uuid,uuid,integer) to service_role;
