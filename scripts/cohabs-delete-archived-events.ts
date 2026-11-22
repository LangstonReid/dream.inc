import { hostedQuery } from './hosted-query.js';

const loft = 'b1ad6b63-a2da-4fe1-ba2c-3e69e2fd4585';
const signup = '9ecc9ae6-2149-47fd-af2e-0def84c06441';
const sharedOrg = '01a1ed64-d6e2-4f86-829f-1bb57410a75b';
const signupOrg = 'cf40c3e4-0710-4735-94d6-83f59ad835c5';
const scopes = "'c3324f29-29fd-4c78-92f5-e79087e61b0a','3db380e4-ae94-4c12-a344-9a3a5c20f921','d858ab5c-888a-4ccd-848c-01d1132051f6'";
const events = `'${loft}','${signup}'`;
const protectedEvents = "'3117bbca-0cdb-485e-9cae-dc6e1743338c','625f6eb5-3e49-413d-8647-afd9a478ab03','8487b529-8e77-4427-a7bf-5034e2f421a2','15c14f21-d2e0-429d-af73-7db51863d96a'";

const counts = `select jsonb_build_object(
  'events',(select count(*) from public.events where id in (${events})),
  'scopes',(select count(*) from public.scopes where id in (${scopes})),
  'scope_memberships',(select count(*) from public.scope_memberships where scope_id in (${scopes})),
  'organizations',(select count(*) from public.organizations where id='${signupOrg}'),
  'entries',(select count(*) from public.entries where scope_id in (${scopes})),
  'capture_archive.dream_events',(select count(*) from capture_archive.dream_events where token in('loft-party','organizer-signup-check-5dtqw5')),
  'capture_archive.dream_memberships',(select count(*) from capture_archive.dream_memberships m
    join public.events e on e.legacy_id=m.event_id where e.id in (${events})),
  'people',0,'auth.users',0)`;

const protectedSnapshot = `select jsonb_build_object(
  'events',(select jsonb_agg(to_jsonb(e) order by e.id) from public.events e where e.id in (${protectedEvents})),
  'scopes',(select jsonb_agg(to_jsonb(s) order by s.id) from public.scopes s where s.event_id in (${protectedEvents}) or (s.organization_id='${sharedOrg}' and s.event_id is null)),
  'live_organization',(select to_jsonb(o) from public.organizations o where o.id='${sharedOrg}'),
  'memberships',(select md5(jsonb_agg(to_jsonb(m) order by m.scope_id,m.person_id)::text)
    from public.scope_memberships m join public.scopes s on s.id=m.scope_id where s.event_id in (${protectedEvents})),
  'entries',(select md5(jsonb_agg(to_jsonb(i) order by i.id)::text)
    from public.entries i join public.scopes s on s.id=i.scope_id where s.event_id in (${protectedEvents})),
  'scores',(select md5(jsonb_agg(to_jsonb(m) order by m.id)::text)
    from public.match_scores m join public.scopes s on s.id=m.scope_id where s.event_id in (${protectedEvents})),
  'positions',(select count(*) from public.people),
  'sign_ins',(select count(*) from auth.users))`;

async function main(){
  const db=new URL(process.env.SUPABASE_DATABASE_URL??'');
  const ref='pxmldbfpxrcstyguedsh';
  if(!db.hostname.includes(ref)&&!decodeURIComponent(db.username).includes(ref))throw Error('Database target does not match the approved Supabase project');
  const [before]=await hostedQuery(`${counts} as deletion_counts`);
  console.log('Row counts before commit:',JSON.stringify(before.deletion_counts));
  if(process.argv[2]!=='--commit-confirmed-deletion')return;

  await hostedQuery(`do $deletion$
  declare before jsonb; after jsonb; r record; n bigint; affected jsonb:='{}'; protected jsonb;
  begin
    perform 1 from public.events where id in (${events}) for update;
    perform 1 from public.scopes where id in (${scopes}) for update;
    perform 1 from public.organizations where id='${signupOrg}' for update;
    if not exists(select 1 from public.events where id='${loft}' and token='loft-party' and organization_id='${sharedOrg}' and archived_at is not null and not active)
      or not exists(select 1 from public.events where id='${signup}' and token='organizer-signup-check-5dtqw5' and organization_id='${signupOrg}' and archived_at is not null and not active)
      or (select count(*) from public.scopes where id in (${scopes}) and
        ((event_id='${loft}' and organization_id='${sharedOrg}') or
         (organization_id='${signupOrg}' and (event_id='${signup}' or (event_id is null and kind='organization')))))<>3
      or not exists(select 1 from public.organizations where id='${signupOrg}' and name='Organizer signup check 5dtqw5')
      or exists(select 1 from public.events where organization_id='${signupOrg}' and id<>'${signup}')
      or exists(select 1 from public.scopes where organization_id='${signupOrg}' and id not in (${scopes})) then
      raise exception 'The approved deletion boundary changed';
    end if;
    before:=(${counts});
    if before is distinct from '${JSON.stringify(before.deletion_counts)}'::jsonb
      or before->>'events'<>'2' or before->>'scopes'<>'3'
      or before->>'scope_memberships'<>'3' or before->>'organizations'<>'1'
      or before->>'capture_archive.dream_events'<>'0' or before->>'capture_archive.dream_memberships'<>'0' then
      raise exception 'Deletion counts no longer match the reviewed set';
    end if;
    protected:=(${protectedSnapshot});
    if jsonb_array_length(protected->'events')<>4 then raise exception 'A protected event is missing';end if;

    -- Abort if an unplanned dependency exists, including future FK tables.
    for r in select ns.nspname schema_name,rel.relname tab,a.attname col,parent.relname parent
      from pg_constraint c join pg_class rel on rel.oid=c.conrelid join pg_namespace ns on ns.oid=rel.relnamespace
      join pg_class parent on parent.oid=c.confrelid
      join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
      where c.contype='f' and c.confrelid in('public.events'::regclass,'public.scopes'::regclass,'public.organizations'::regclass)
        and c.conrelid not in('public.events'::regclass,'public.scopes'::regclass,'public.scope_memberships'::regclass)
    loop
      execute format('select count(*) from %I.%I where %I=any($1)',r.schema_name,r.tab,r.col) into n
        using case r.parent when 'events' then array[${events}]::uuid[]
            when 'scopes' then array[${scopes}]::uuid[] else array['${signupOrg}']::uuid[] end;
      if n<>0 then raise exception 'Unplanned dependency in %.% (% rows)',r.schema_name,r.tab,n;end if;
      affected:=affected||jsonb_build_object(r.tab,0);
    end loop;
    delete from public.scope_memberships where scope_id in (${scopes});
    get diagnostics n=row_count; affected:=affected||jsonb_build_object('scope_memberships',n);
    delete from public.scopes where id in (${scopes});
    get diagnostics n=row_count; affected:=affected||jsonb_build_object('scopes',n);
    delete from public.events where id in (${events});
    get diagnostics n=row_count; affected:=affected||jsonb_build_object('events',n);
    delete from public.organizations where id='${signupOrg}';
    get diagnostics n=row_count; affected:=affected||jsonb_build_object('organizations',n);
    set constraints all immediate;
    after:=(${protectedSnapshot});
    if protected is distinct from after or not (affected @> '{"scope_memberships":3,"scopes":3,"events":2,"organizations":1}'::jsonb)
      then raise exception 'Protected data or final deleted count changed';end if;
    raise notice 'Rows before commit: %',affected||'{"people":0,"auth.users":0}'::jsonb;
  end $deletion$;`,true);
  console.log('After commit:',JSON.stringify(await hostedQuery(`${counts} as remaining`)));
  console.log('All four protected events, their scoped records, the shared organization, and account counts were unchanged by deletion.');
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Deletion stopped');process.exitCode=1;});
