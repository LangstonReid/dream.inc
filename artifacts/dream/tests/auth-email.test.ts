import assert from 'node:assert/strict';
import { requestAccountEmail, signupWithEmail, verifyAccountEmailCode } from '../src/lib/live/auth-email';

const input = {
  email: ' Attendee@Example.invalid ', password: 'synthetic-only-password',
  firstName: ' Test ', lastName: ' Attendee ',
  redirectTo: 'https://app.invalid/auth/callback?next=%2Fonboard%3Fe%3Devent-123%26resume%3D1',
};
const confirmed = { id: 'test-user', email_confirmed_at: '2026-01-01' };
let identities: object[] = [{}], session: any = null, signupError: any = null;
let emailError: any = null, codeError: any = null, codeSession = true, isConfirmed = true;
const calls: { name: string; args: any }[] = [];
const auth = {
  signUp: async (args: any) => {
    calls.push({ name: 'signup', args });
    return { data: { user: { identities }, session }, error: signupError };
  },
  signInWithOtp: async (args: any) => {
    calls.push({ name: 'email', args });
    return { data: {}, error: emailError };
  },
  verifyOtp: async (args: any) => {
    calls.push({ name: 'verify', args });
    return { data: { session: codeSession ? { user: confirmed } : null }, error: codeError };
  },
  getUser: async () => ({
    data: { user: { ...confirmed, email_confirmed_at: isConfirmed ? confirmed.email_confirmed_at : null } },
    error: null,
  }),
} as any;

assert.deepEqual(await signupWithEmail(auth, input),{session:null,verificationType:'signup'});
assert.deepEqual(calls.map(c => c.name), ['signup'], 'New accounts use the genuine signup confirmation');
assert.equal(calls[0].args.email, 'attendee@example.invalid');
assert.equal(calls[0].args.options.emailRedirectTo, input.redirectTo);
assert.deepEqual(calls[0].args.options.data, { firstName: 'Test', lastName: 'Attendee' });

calls.length = 0; identities = [];
assert.deepEqual(await signupWithEmail(auth, input),{session:null,verificationType:'email'});
assert.deepEqual(calls.map(c => c.name), ['signup', 'email'], 'Neutral duplicate signup must not become a no-email dead end');
assert.equal(calls[1].args.options.shouldCreateUser, false, 'A returning attendee must reuse their account');
assert.equal(calls[1].args.options.emailRedirectTo, input.redirectTo, 'The original invite destination survives');
assert.ok(!('password' in calls[1].args) && !('data' in calls[1].args.options), 'Access mail must not change existing passwords or profile metadata');

for (const code of ['user_already_exists', 'email_exists']) {
  calls.length = 0; signupError = { code };
  assert.equal((await signupWithEmail(auth, input)).verificationType,'email');
  assert.deepEqual(calls.map(c => c.name), ['signup', 'email']);
}
signupError = null;
emailError = { code: 'email_delivery_failed' };
await assert.rejects(signupWithEmail(auth, input), error => error === emailError);
emailError = null; signupError = { code: 'over_email_send_rate_limit' }; calls.length = 0;
await assert.rejects(signupWithEmail(auth, input), error => error === signupError);
assert.deepEqual(calls.map(c => c.name), ['signup'], 'Do not retry a provider error with another send');

signupError = null; identities = [{}]; session = { user: confirmed }; calls.length = 0;
assert.deepEqual(await signupWithEmail(auth, input),{session,verificationType:'signup'});
assert.deepEqual(calls.map(c => c.name), ['signup']);
session = null; calls.length = 0;
await requestAccountEmail(auth, input);
assert.equal(calls[0].args.options.shouldCreateUser, false);
assert.equal(calls[0].args.email, 'attendee@example.invalid');

calls.length = 0;
assert.equal((await verifyAccountEmailCode(auth, input.email, ' 123456 ','email')).id, confirmed.id);
assert.deepEqual(calls[0].args, { email: 'attendee@example.invalid', token: '123456', type: 'email' });
assert.equal((await verifyAccountEmailCode(auth, input.email, '12345678','signup')).id, confirmed.id, 'Eight-digit signup codes use the confirmation token type');
assert.equal(calls[1].args.type,'signup');
calls.length = 0;
await assert.rejects(verifyAccountEmailCode(auth, input.email, '12345'));
await assert.rejects(verifyAccountEmailCode(auth, input.email, '12345x'));
assert.equal(calls.length, 0, 'Malformed codes must not be sent to the provider');
codeError = { code: 'otp_expired' };
await assert.rejects(verifyAccountEmailCode(auth, input.email, '123456'), error => error === codeError);
codeError = null; codeSession = false;
await assert.rejects(verifyAccountEmailCode(auth, input.email, '123456'), /invalid|expired/);
codeSession = true; isConfirmed = false;
await assert.rejects(verifyAccountEmailCode(auth, input.email, '123456'), /confirmed/);
console.log('New signup, returning attendee email, delivery errors, invite preservation, and verified email-code regressions passed');
