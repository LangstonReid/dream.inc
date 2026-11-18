// Explicit owner-authorized fixture maintenance only. No providers or auth/session APIs.
// Dry run: FOUNDER_OWNER_EMAIL=<existing account> pnpm exec tsx scripts/founder-organizer-maintenance.ts
// Apply: same command with --apply --confirm-founder-only
import {hostedQuery} from './hosted-query.js';

const scope='23340cda-344b-46b5-a6c4-f07a28b33dac';
const email=process.env.FOUNDER_OWNER_EMAIL?.trim().toLowerCase();
if(!email||!/^[a-z0-9.!#$%&*+/=?^_`{|}~@-]+$/.test(email)||!email.includes('@'))throw Error('FOUNDER_OWNER_EMAIL must identify the owner-authorized existing account');
const literal=(value:string)=>`'${value.replaceAll("'","''")}'`;
const target=literal(email);

async function inspect(){
  return hostedQuery(`select
    (select count(*) from auth.users where lower(email)=${target} and deleted_at is null) auth_accounts,
    (select count(*) from auth.users where lower(email)=${target} and deleted_at is null and email_confirmed_at is not null) confirmed_accounts,
    (select count(*) from people p join auth.users u on u.id=p.auth_user_id
      where lower(u.email)=${target} and u.deleted_at is null and p.email=${target}) linked_people,
    (select jsonb_build_object('scope',s.id,'fixture',s.labels->>'fixture','paused',s.matching_paused,
      'event',e.legacy_id,'owner_is_target',e.owner_id=(select p.id from people p join auth.users u on u.id=p.auth_user_id where lower(u.email)=${target} and u.deleted_at is null),
      'strictness',e.presentation->'strictness','digest_timezone',to_jsonb(e)->'digest_timezone',
      'capture_event_visible',exists(select 1 from people ap join auth.users au on au.id=ap.auth_user_id
        cross join lateral jsonb_array_elements(public.capture_snapshot(ap.id)->'events') ce
        where lower(au.email)=${target} and ce->>'id'=e.legacy_id and ce->>'owner_id'=au.id::text),
      'presentation_ready',e.presentation ?& array['kind','host','logoText','accent','dateLabel','location','strictness','attendeeLabel','giveCategories','dreamExamples','createdAt'],
      'organizer_projection_installed',to_regprocedure('public.organizer_match_cards(uuid,uuid,integer)') is not null,
      'organizer_membership',exists(select 1 from scope_memberships m join people p on p.id=m.person_id join auth.users u on u.id=p.auth_user_id
        where m.scope_id=s.id and lower(u.email)=${target} and m.role='organizer' and m.left_at is null),
      'entries',(select count(*) from entries where scope_id=s.id),'pairs',(select count(*) from pair_scores where scope_id=s.id),
      'completed',(select count(*) from scope_memberships where scope_id=s.id and left_at is null and onboarding_completed_at is not null))
      from scopes s join events e on e.id=s.event_id where s.id='${scope}') fixture`);
}

async function main(){
  const proof=await inspect();
  console.log(JSON.stringify({mode:'read-only-preflight',proof},null,2));
  if(proof[0]?.fixture?.owner_is_target&&proof[0]?.fixture?.organizer_projection_installed){
    const cards=await hostedQuery(`select card->>'organizer_status' status,count(*) cards,
      count(*) filter(where (card->>'filled')::boolean) floor_added
      from public.organizer_match_cards(
        (select p.id from public.people p join auth.users u on u.id=p.auth_user_id where lower(u.email)=${target} and u.deleted_at is null),
        '${scope}',60) card group by card->>'organizer_status'`);
    console.log(JSON.stringify({mode:'read-only-service-projection-not-browser-auth',cards},null,2));
  }
  if(!process.argv.includes('--apply'))return;
  if(!process.argv.includes('--confirm-founder-only'))throw Error('Require --confirm-founder-only');
  await hostedQuery(`do $maintenance$
    declare sc public.scopes; ev public.events; actor public.people; n integer; orgs jsonb; other_members jsonb;
      entries_before jsonb; pairs_before jsonb; host_name text;
    begin
      perform set_config('lock_timeout','5s',true);
      perform set_config('statement_timeout','30s',true);
      select count(*) into n from auth.users where lower(email)=${target} and deleted_at is null and email_confirmed_at is not null;
      if n<>1 then raise exception 'Exactly one confirmed existing auth account required'; end if;
      select p.* into strict actor from public.people p join auth.users u on u.id=p.auth_user_id
        where lower(u.email)=${target} and u.deleted_at is null and p.email=${target};
      select * into strict sc from public.scopes where id='${scope}' for update;
      if sc.kind<>'event' or sc.labels->>'fixture' is distinct from 'founder-dinner-v1' or not sc.matching_paused
        then raise exception 'Expected paused Founder dinner fixture only'; end if;
      select * into strict ev from public.events where id=sc.event_id for update;
      if ev.legacy_id<>'founder-dinner-qa-event' or ev.organization_id<>sc.organization_id or ev.name<>'Founder dinner QA'
        then raise exception 'Fixture event identity mismatch'; end if;
      if to_jsonb(ev)->>'digest_timezone' is not null then
        raise exception 'Digest scheduling must remain unconfigured to prevent real organizer mail'; end if;
      if ev.owner_id<>actor.id and not exists(select 1 from public.people p where p.id=ev.owner_id
        and p.id='bf30005e-00c3-49a1-a741-99c249ad52d9' and p.auth_user_id is null
        and p.email like 'founder-dinner-%@qa.dream.invalid') then
        raise exception 'Current owner is not the expected unlinked fixture identity'; end if;
      select jsonb_agg(to_jsonb(o) order by o.id) into orgs from public.organizations o;
      select jsonb_agg(to_jsonb(m) order by m.scope_id,m.person_id) into other_members from public.scope_memberships m where m.scope_id<>sc.id;
      select jsonb_agg(to_jsonb(e) order by e.id) into entries_before from public.entries e where e.scope_id=sc.id;
      select jsonb_agg(to_jsonb(p) order by p.person_a,p.person_b) into pairs_before from public.pair_scores p where p.scope_id=sc.id;
      host_name:=coalesce(nullif(btrim(actor.first_name||' '||actor.last_name),''),nullif(actor.display_name,''));
      if host_name is null then raise exception 'Existing account has no host display name'; end if;
      update public.events set owner_id=actor.id,presentation=
        jsonb_build_object('kind','Dinner','host',host_name,'hostLine','','logoText','F','accent','#A4482A',
          'dateLabel','Founder dinner QA','location','QA fixture','attendeeLabel','guests',
          'giveCategories','[]'::jsonb,'dreamExamples','[]'::jsonb,'createdAt',ev.created_at)
        ||ev.presentation||jsonb_build_object('strictness',60),updated_at=now() where id=ev.id;
      insert into public.scope_memberships(scope_id,person_id,role) values(sc.id,actor.id,'organizer')
        on conflict(scope_id,person_id) do update set role='organizer',left_at=null;
      if orgs is distinct from (select jsonb_agg(to_jsonb(o) order by o.id) from public.organizations o)
        or other_members is distinct from (select jsonb_agg(to_jsonb(m) order by m.scope_id,m.person_id) from public.scope_memberships m where m.scope_id<>sc.id)
        or entries_before is distinct from (select jsonb_agg(to_jsonb(e) order by e.id) from public.entries e where e.scope_id=sc.id)
        or pairs_before is distinct from (select jsonb_agg(to_jsonb(p) order by p.person_a,p.person_b) from public.pair_scores p where p.scope_id=sc.id)
        then raise exception 'Fixture maintenance invariant failed'; end if;
    end $maintenance$;`,true);
  console.log(JSON.stringify({mode:'applied-founder-only',proof:await inspect()},null,2));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
