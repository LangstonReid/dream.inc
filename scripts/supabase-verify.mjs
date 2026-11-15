// Integration verification against the explicitly configured Supabase project.
// Temporary auth fixtures are removed in finally. No email is sent.
import { randomUUID, randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import pg from 'pg';
const { Client } = pg;
const ca = await (await fetch('https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt')).text();
const sql = new Client({ connectionString: process.env.SUPABASE_DATABASE_URL, ssl: { ca, rejectUnauthorized: true }, connectionTimeoutMillis: 15000 });
const project = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_PUBLISHABLE_KEY;
const ids = [randomUUID(), randomUUID()];
const password = randomBytes(24).toString('base64url');
const emails = ids.map(id => `dream-verify-${id}@example.com`);
const eventId = `verify-${randomUUID()}`;
async function request(path, token, method = 'GET', body) {
  const response = await fetch(new URL(path, project), { method, headers: {
    apikey: key, ...(token ? { Authorization: `Bearer ${token}` } : {}),
    'Content-Type': 'application/json', Prefer: 'return=representation',
  }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, ok: response.ok, data: await response.json().catch(() => null) };
}
try {
  await sql.connect();
  for (let i = 0; i < ids.length; i++) {
    await sql.query(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,email_change,email_change_token_new,recovery_token)
    values('00000000-0000-0000-0000-000000000000',$1,'authenticated','authenticated',$2,extensions.crypt($3,extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"firstName":"Verification","lastName":"Fixture"}',now(),now(),'','','','')`, [ids[i], emails[i], password]);
    await sql.query(`insert into auth.identities(id,user_id,identity_data,provider,provider_id,created_at,updated_at)
      values($1::uuid,$1::uuid,jsonb_build_object('sub',$1::text,'email',$2::text),'email',$1::text,now(),now())`, [ids[i], emails[i]]);
  }
  const tokens = [];
  for (const email of emails) {
    const auth = await request('/auth/v1/token?grant_type=password', null, 'POST', { email, password });
    assert.equal(auth.ok, true, 'Real Supabase password sign-in');
    tokens.push(auth.data.access_token);
  }
  const [owner, attendee] = tokens;
  const event = { id: eventId, token: eventId, name: 'Verification event', active: true, host: 'Verification', accent: '#234567' };
  assert.equal((await request('/rest/v1/dream_events', owner, 'POST', { id: eventId, token: eventId, data: event })).ok, true, 'Owner creates event');
  const invite = await request('/rest/v1/rpc/dream_invite', null, 'POST', { invite_key: eventId });
  assert.equal(invite.data.name, event.name, 'Anonymous invite lookup');
  assert.equal((await request('/rest/v1/dream_memberships?select=*', null)).ok, false, 'Anonymous profile access denied');
  const hidden = await request('/rest/v1/dream_events?select=id', attendee);
  assert.equal(hidden.data.some(e => e.id === eventId), false, 'Unrelated attendee cannot list event');
  const attack = await request(`/rest/v1/dream_events?id=eq.${eventId}`, attendee, 'PATCH', { data: { ...event, name: 'Not allowed' } });
  assert.equal(attack.ok && attack.data.length > 0, false, 'Non-owner cannot edit event');
  assert.equal((await request('/rest/v1/dream_profiles', attendee, 'POST', { id: ids[1], data: { firstName: 'Verification', lastName: 'Fixture' } })).ok, true);
  const items = [1,2,3].map(i => ({ id: `item-${i}`, text: `Specific example ${i}`, category: 'general', source: 'user_added' }));
  const membership = { eventId, mode: 'typed', profile: { northStar: 'Verification', dreams: items, gives: items, links: {}, visibility: {}, raw: { private: 'Must never be saved' }, resume: { bytes: 'Must never be saved' } } };
  const invalid = await request('/rest/v1/rpc/dream_save_membership', attendee, 'POST', { event_key: eventId, member_data: { ...membership, profile: { ...membership.profile, gives: items.slice(0,2) } } });
  assert.equal(invalid.ok, false, 'Fewer than three gives rejected on server');
  const saved = await request('/rest/v1/rpc/dream_save_membership', attendee, 'POST', { event_key: eventId, member_data: membership });
  assert.equal(saved.ok, true, 'Valid membership saved');
  const ownerRows = await request(`/rest/v1/dream_memberships?event_id=eq.${eventId}`, owner);
  assert.equal(ownerRows.data.length, 1, 'Organizer sees submitted profile');
  assert.equal('raw' in ownerRows.data[0].data.profile, false, 'Private raw answers stripped');
  assert.equal('resume' in ownerRows.data[0].data.profile, false, 'Resume data stripped');
  const privateProfile = await request(`/rest/v1/dream_profiles?id=eq.${ids[1]}`, owner);
  assert.equal(privateProfile.data.length, 0, 'Organizer cannot read private account record');
  const writeOther = await request('/rest/v1/dream_profiles', owner, 'POST', { id: ids[1], data: { firstName: 'Impersonation' } });
  assert.equal(writeOther.ok, false, 'Cross-account profile writes denied');
  const readBack = await request(`/rest/v1/dream_memberships?event_id=eq.${eventId}`, attendee);
  assert.equal(readBack.data[0].data.profile.gives.length, 3, 'Profile persists on a fresh request');
  const { rows } = await sql.query("select count(*)::int as protected from pg_tables where schemaname='public' and tablename like 'dream_%' and rowsecurity");
  assert.equal(rows[0].protected, 4, 'All four tables have row-level security');
  process.stdout.write('PASS: real auth, event creation, public invites, persistence, three-give validation, private-data stripping, and account/organizer isolation.\n');
} catch (error) {
  process.stderr.write(`FAIL: ${error instanceof assert.AssertionError ? error.message : error.code ?? 'Verification failed'}\n`);
  process.exitCode = 1;
} finally {
  await sql.query('delete from auth.users where id=any($1::uuid[])', [ids]).catch(() => undefined);
  await sql.end();
}
