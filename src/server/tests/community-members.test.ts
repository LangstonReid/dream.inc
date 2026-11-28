import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testDatabase } from '../data/test-database.js';
import { createFixture } from '../data/synthetic-fixtures.js';
import { invitationMail, memberInput } from '../data/community-members.js';

test('invitation inputs and email rendering use ordinary scanner-safe join pages', () => {
  const invite = memberInput.parse({ operation: 'invite', eventId: 'house', email: 'Member@Example.com', name: 'Member' });
  assert.ok('email' in invite);
  assert.equal(invite.email, 'member@example.com');
  assert.equal(memberInput.safeParse({ operation: 'invite', eventId: 'house', email: 'bad', name: '' }).success, false);
  assert.equal(memberInput.safeParse({ operation: 'remove', eventId: 'house', personId: 'anything', force: true }).success, false);
  const mail = invitationMail({ deliveryId: 'job', invitationId: 'inv', name: '<script>', email: 'member@example.com',
    eventName: 'Fictional <house>', token: 'fictional-house' }, { from: 'hello@dream.inc', matchesUrl: 'https://dream.example.com/matches' });
  assert.match(mail.text, /https:\/\/dream.example.com\/i\/fictional-house/);
  assert.ok(mail.html.includes('&lt;script&gt;'));
  assert.ok(!mail.html.includes('<script>'));
  assert.ok(!mail.html.includes('/verify'));
});

test('organizer directory, pending invitations and scoped soft removal are safe and preserve history', async () => {
  const db = await testDatabase();
  try {
    const f = await createFixture(db, 4);
    await db.exec('insert into auth.users(id,email) select id,email from people; update people set auth_user_id=id');
    const [owner, member, other, outsider] = f.people;
    const event = { id: 'member-test-house', name: 'Fictional House', token: 'member-test-house', active: true };
    const eid = (await db.query<{ id: string }>('select capture_save_event($1,$2::jsonb) id', [owner, JSON.stringify(event)])).rows[0].id;
    const scope = (await db.query<{ id: string }>('select id from scopes where event_id=$1', [eid])).rows[0].id;
    await db.query("select capture_join($1,$2,$3::jsonb)", [member, event.id, JSON.stringify({ profile: {
      northStar: 'A shared goal', linkedin: 'https://linkedin.com/in/fictional', links: { instagram: 'https://instagram.com/fictional', resume: 'javascript:alert(1)' },
      visibility: { linkedin: true, instagram: false, resume: true }, raw: { secret: 'PRIVATE BACKGROUND' }, resume: { name: 'PRIVATE RESUME' },
    } })]);
    await db.query('update scope_memberships set onboarding_completed_at=now() where scope_id=$1 and person_id=$2', [scope, member]);
    // Place six real versioned fixture entries into this community.
    await db.query('update entries set scope_id=$1 where person_id=$2 and scope_id=$3', [scope, member, f.scope]);
    await db.query("update entries set state='fulfilled' where scope_id=$1 and person_id=$2 and side='dream' and position=1", [scope, member]);
    const list = async (actor = owner) => (await db.query<{ data: any[] }>('select organizer_member_directory($1,$2) data', [actor, scope])).rows[0].data;
    const action = async (operation: string, person: string | null, email: string | null = null, name: string | null = null) =>
      (await db.query<{ data: any }>('select organizer_member_action($1,$2,$3,$4,$5,$6) data', [owner, scope, operation, person, email, name])).rows[0].data;
    await assert.rejects(list(member), /Access denied/);
    await assert.rejects(list(outsider), /Access denied/);
    let profile = (await list()).find(p => p.person.id === member);
    assert.equal(profile.person.dreamEntries.length, 3);
    assert.equal(profile.person.giveEntries.length, 3);
    assert.equal(profile.person.email, `${member}@synthetic.invalid`);
    assert.equal(profile.dreamsHelped, 1);
    assert.equal(profile.helpedOthers, null);
    assert.ok(profile.lastActiveAt);
    assert.deepEqual(profile.links, { linkedin: 'https://linkedin.com/in/fictional' });
    assert.ok(!JSON.stringify(profile).includes('PRIVATE'));
    await assert.rejects(action('remove', owner), /cannot be removed/);
    await assert.rejects(action('remove', outsider), /Member not found/);
    const email = 'pending@example.com';
    const first = await action('invite', null, email, 'Pending Member');
    const pendingId = `invitation:${first.invitationId}`;
    assert.equal((await list()).filter(p => p.canReinvite).length, 1);
    await assert.rejects(action('reinvite', pendingId), /wait a minute/);
    await db.query("update community_invitations set last_sent_at=now()-interval '2 minutes' where id=$1", [first.invitationId]);
    const retry = await action('reinvite', pendingId);
    assert.equal(retry.deliveryId, first.deliveryId, 'uncertain submissions retain idempotency key');
    await db.query("update community_invitation_deliveries set status='submitted' where id=$1", [first.deliveryId]);
    await db.query("update community_invitations set last_sent_at=now()-interval '2 minutes' where id=$1", [first.invitationId]);
    const resend = await action('reinvite', pendingId);
    assert.notEqual(resend.deliveryId, first.deliveryId, 'explicit resend after submission is a new delivery');
    await db.query('update people set email=$1 where id=$2', [email, other]);
    await db.query("select capture_join($1,$2,'{}')", [other, event.id]);
    assert.equal((await list()).filter(p => p.canReinvite).length, 0);
    await assert.rejects(action('reinvite', pendingId), /Only pending/);
    await assert.rejects(action('remove', pendingId), /already joined/);
    await db.query('update people set email=$1 where id=$2', ['changed@example.com', other]);
    assert.ok((await list()).find(p => p.person.id === other)?.invitedAt, 'invitation date survives an email change');
    await action('remove', member);
    assert.ok(!(await list()).some(p => p.person.id === member));
    assert.equal((await db.query('select id from people where id=$1', [member])).rows.length, 1);
    assert.equal((await db.query('select id from entries where person_id=$1 and scope_id=$2', [member, scope])).rows.length, 6);
    assert.equal((await db.query('select 1 from scope_memberships where person_id=$1 and scope_id=$2 and left_at is null', [member, f.scope])).rows.length, 1);
    assert.equal((await db.query("select 1 from entries where person_id=$1 and scope_id=$2 and state='active'", [member, scope])).rows.length, 0);
    const cancellation = await action('invite', null, 'cancel@example.com', 'Cancelled Invite');
    await action('remove', `invitation:${cancellation.invitationId}`);
    assert.equal((await db.query<{ status: string }>('select status from community_invitations where id=$1', [cancellation.invitationId])).rows[0].status, 'cancelled');
    await db.query("insert into community_invitation_deliveries(invitation_id,status) select $1,'submitted' from generate_series(1,100)", [cancellation.invitationId]);
    await assert.rejects(action('invite', null, 'limited@example.com', 'Limited Invite'), /invitation limit/);
    await db.query('update people set auth_user_id=null,email=$2 where id=$1', [other, 'erased@example.invalid']);
    const erased = (await db.query<{ email: string; display_name: string; status: string }>('select email,display_name,status from community_invitations where id=$1', [first.invitationId])).rows[0];
    assert.notEqual(erased.email, email);
    assert.equal(erased.display_name, 'Former member');
    assert.equal(erased.status, 'cancelled');
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from community_invitations'), /permission denied/);
    await assert.rejects(db.query('select organizer_member_directory($1,$2)', [owner, scope]), /permission denied/);
    await db.exec('reset role');
    await db.exec('set role service_role');
    assert.ok((await list()).some(p => p.person.id === other));
    await assert.rejects(list(outsider), /Access denied/);
    await db.exec('reset role');
  } finally { await db.close(); }
});
