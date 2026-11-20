import { randomUUID } from 'node:crypto';
import { hostedQuery } from './hosted-query.js';
import { pizzaDinnerProfiles } from './pizza-dinner-data.js';

const eventKey = 'pizza-dinner-party-qa';
const eventName = 'Pizza Dinner Party QA';
const fixtureKey = `${eventKey}-v1`;
const realTrialScope = 'abdea111-90e6-4cdf-871a-88ecd67d39b7';
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const eventSql = literal(eventKey);
const fixtureSql = literal(fixtureKey);
const ownerQuery = `select e.owner_id from public.scopes s
  join public.events e on e.id=s.event_id
  join public.people p on p.id=e.owner_id
  join auth.users u on u.id=p.auth_user_id
  where s.id='${realTrialScope}' and s.kind='event' and e.name='Real PoD Pizza Dinner'
    and u.deleted_at is null and u.email_confirmed_at is not null`;

async function inspect() {
  const [status] = await hostedQuery(`select
    (select count(*)::int from (${ownerQuery}) owner) confirmed_owners,
    (select count(*)::int from public.scope_memberships
      where scope_id='${realTrialScope}' and role='attendee' and left_at is null
        and onboarding_completed_at is not null) real_trial_attendees,
    (select jsonb_build_object(
      'event',e.name,'owner_verified',e.owner_id=(${ownerQuery}),
      'signup_closed',not e.active and not s.active,'paused',s.matching_paused,
      'budget_cents',o.ai_budget_cents,'digest_scheduled',e.digest_timezone is not null,
      'people_in_organizer_list',(select count(*) from jsonb_array_elements(public.capture_snapshot(e.owner_id)->'members') v
        where v->>'event_id'=${eventSql}),
      'fake_profiles',(select count(*) from public.scope_memberships m join public.people p on p.id=m.person_id
        where m.scope_id=s.id and m.role='attendee' and m.onboarding_completed_at is not null and m.left_at is null
          and p.auth_user_id is null and p.email like 'pizza-dinner-%@example.invalid'),
      'dreams',(select count(*) from public.entries where scope_id=s.id and side='dream' and current_version_id is not null),
      'gives',(select count(*) from public.entries where scope_id=s.id and side='give' and current_version_id is not null),
      'jobs',(select count(*) from public.scoring_jobs where scope_id=s.id),
      'ledger_rows',(select count(*) from public.ai_spend_ledger where scope_id=s.id),
      'email_jobs',(select count(*) from public.notification_outbox n join public.matches m on m.id=n.match_id where m.scope_id=s.id))
      from public.events e join public.scopes s on s.event_id=e.id join public.organizations o on o.id=s.organization_id
      where e.legacy_id=${eventSql} and s.labels->>'fixture'=${fixtureSql}) fixture`);
  return status;
}

async function main() {
  const apply = process.argv.slice(2).join(' ') === '--confirm-pizza-qa-only';
  if (process.argv.length > 2 && !apply) throw Error('Expected no arguments (preview), or --confirm-pizza-qa-only.');
  const allText = pizzaDinnerProfiles.flatMap(p => [...p[2], ...p[3]].map(([, text]) => text));
  if (pizzaDinnerProfiles.length !== 22 || new Set(pizzaDinnerProfiles.map(p => p[0])).size !== 22 ||
    allText.length !== 132 || new Set(allText).size !== 132 || allText.some(t => t.length < 3 || t.length > 300)) {
    throw Error('Expected twenty-two unique people and 132 unique entry texts of 3–300 characters.');
  }
  const before = await inspect();
  if (before.confirmed_owners !== 1) throw Error('Expected one confirmed owner of the original real trial.');
  if (!apply || before.fixture) {
    console.log(JSON.stringify({ mode: before.fixture ? 'already-seeded-no-change' : 'read-only-preview', ...before }, null, 2));
    return;
  }
  const roster = pizzaDinnerProfiles.map(([name, goal, dreams, gives], i) => {
    const [first, last] = [name.split(' ')[0]!, name.split(' ').slice(1).join(' ')];
    return { id: randomUUID(), first, last, goal,
      email: `pizza-dinner-${String(i + 1).padStart(2, '0')}@example.invalid`,
      entries: ([['dream', dreams], ['give', gives]] as const).flatMap(([side, items]) =>
        items.map(([category, text], position) => ({ side, position: position + 1, category, text,
          entry_id: randomUUID(), version_id: randomUUID() }))) };
  });
  const token = `${eventKey}-${randomUUID()}`;

  // One scoped, all-or-nothing fixture insert. It never invokes signup, mail,
  // onboarding completion, or the enqueue/label/embed/score paths.
  await hostedQuery(`do $pizza_qa$
    declare owner uuid; org_id uuid; ev_id uuid; sc_id uuid; host_name text;
      roster jsonb := ${literal(JSON.stringify(roster))}::jsonb;
      person record; item record; slots jsonb;
    begin
      perform set_config('lock_timeout','5s',true);
      perform set_config('statement_timeout','25s',true);
      perform pg_advisory_xact_lock(hashtext(${fixtureSql}));
      select owner_id into strict owner from (${ownerQuery}) original_owner;
      select display_name into strict host_name from public.people where id=owner;
      if exists(select 1 from public.events where legacy_id=${eventSql} or name=${literal(eventName)})
        or exists(select 1 from public.scopes where labels->>'fixture'=${fixtureSql})
        or exists(select 1 from public.people where email like 'pizza-dinner-%@example.invalid')
        or exists(select 1 from auth.users where lower(email) like 'pizza-dinner-%@example.invalid')
      then raise exception 'Pizza QA identity collision; nothing was changed'; end if;

      insert into public.organizations(owner_id,name,ai_budget_cents)
        values(owner,${literal(eventName)},0) returning id into org_id;
      insert into public.events(legacy_id,organization_id,owner_id,token,name,active,presentation)
        values(${eventSql},org_id,owner,${literal(token)},${literal(eventName)},false,
          jsonb_build_object('name',${literal(eventName)},'kind','Dinner','host',host_name,
            'logoText','P','accent','#A4482A','dateLabel','Fictional test event','location','Los Angeles',
            'attendeeLabel','guests','giveCategories','[]'::jsonb,'dreamExamples','[]'::jsonb,
            'createdAt',now(),'strictness',60)) returning id into ev_id;
      insert into public.scopes(kind,organization_id,event_id,name,labels,active,matching_paused)
        values('event',org_id,ev_id,${literal(eventName)},jsonb_build_object('fixture',${fixtureSql}),false,true)
        returning id into sc_id;
      insert into public.scope_memberships(scope_id,person_id,role) values(sc_id,owner,'organizer');
      for person in select * from jsonb_to_recordset(roster)
        as r(id uuid,first text,last text,goal text,email text,entries jsonb)
      loop
        insert into public.people(id,email,first_name,last_name,display_name)
          values(person.id,person.email,person.first,person.last,person.first||' '||person.last);
        insert into public.scope_memberships(scope_id,person_id,role,onboarding_completed_at,profile_settings)
          values(sc_id,person.id,'attendee',now(),jsonb_build_object('mode','typed','profile',
            jsonb_build_object('firstName',person.first,'lastName',person.last,'northStar',person.goal)));
        for item in select * from jsonb_to_recordset(person.entries)
          as r(entry_id uuid,version_id uuid,side text,position smallint,category text,text text)
        loop
          slots := jsonb_build_object('what',jsonb_build_object('value',item.text,'source','typed'));
          insert into public.entries(id,person_id,scope_id,side,position)
            values(item.entry_id,person.id,sc_id,item.side,item.position);
          insert into public.entry_versions(id,entry_id,raw_text,accepted_text,slots,template_id,content_hash,ui_metadata)
            values(item.version_id,item.entry_id,item.text,item.text,slots,'legacy',
              encode(extensions.digest(convert_to(jsonb_build_object('accepted_text',item.text,'slots',slots)::text,'UTF8'),'sha256'),'hex'),
              jsonb_build_object('category',item.category,'source','user_added'));
          update public.entries set current_version_id=item.version_id where id=item.entry_id;
        end loop;
      end loop;
      if (select count(*) from jsonb_array_elements(public.capture_snapshot(owner)->'members') m where m->>'event_id'=${eventSql})<>22
        or exists(select 1 from public.scoring_jobs where scope_id=sc_id)
        or exists(select 1 from public.ai_spend_ledger where scope_id=sc_id) then
        raise exception 'Fixture failed organizer visibility or no-spend validation';
      end if;
    end $pizza_qa$;`, true);

  const after = await inspect();
  const fixture = after.fixture;
  if (after.real_trial_attendees !== before.real_trial_attendees || fixture?.people_in_organizer_list !== 22 ||
    fixture.fake_profiles !== 22 || fixture.dreams !== 66 || fixture.gives !== 66 ||
    !fixture.owner_verified || !fixture.signup_closed || !fixture.paused || fixture.budget_cents !== 0 ||
    fixture.digest_scheduled || fixture.jobs !== 0 || fixture.ledger_rows !== 0 || fixture.email_jobs !== 0) {
    throw Error('Post-insert check did not match the expected isolated fixture. Inspect before retrying.');
  }
  console.log(JSON.stringify({ mode: 'seeded-pizza-qa-only', ...after }, null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Failed to seed Pizza Dinner Party QA.');
  process.exitCode = 1;
});
