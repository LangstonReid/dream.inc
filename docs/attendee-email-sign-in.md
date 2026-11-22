# Password-free attendee email links

## Rollout

This work does not publish Dream, install the migration on hosted Supabase, enable the feature, or send any email.

1. Install `supabase/migrations/20261122004300_attendee_email_sign_in.sql` on Dream's Supabase project using the project's normal Supabase CLI plan and push process. Run the read-only plan first and confirm the target and pending migrations. The migration needs permission to create an `AFTER UPDATE` trigger on `auth.users`. It does not rewrite existing users or delivery settings.
2. Keep `DREAM_EMAIL_SIGN_IN_ENABLED` unset until both the new web page and API are deployed. To turn it on at rollout, set `DREAM_EMAIL_SIGN_IN_ENABLED=true` in the production environment. Keep it unset in shared/preview settings to avoid issuing preview links into the hosted queue.
3. Keep the existing production `DREAM_APP_URL`, Supabase project URL, publishable key, server service credential, sender, and Resend connection. This feature uses the existing `SESSION_SECRET` (at least 32 characters) to reproduce the exact same link on delivery retry. Never put it in a public or `VITE_` setting. Confirm outbound email click tracking is off so nothing rewrites or records the link.

No Supabase Auth template, redirect allowlist, sender, or OTP settings need to change. For an explicitly authorized isolated preview that exercises the Settings sign-out control, the server accepts `DREAM_EMAIL_LOGOUT_PREVIEW_ORIGIN` as a second exact origin **for global logout only**. Continue/inspect always require the canonical configured origin.

## Behavior and security

- New introduction buttons open the individual match. Introduced and unread-message emails open the conversation. “You’re in” opens the member’s profile. Existing emails and the organizer paths are unchanged. A privileged role anywhere on the account excludes it from password-free issuance and exchange.
- The 14-day credential is in the URL fragment, which HTTP GET cannot send. Even running the app only performs a read-only inspection until a person presses the button. The database keeps a digest, not the bearer. The existing mail outboxes keep ordinary links; the replacement happens immediately before transport and retries reproduce the same credential.
- Exchange atomically claims the credential and commits consumption only after the server obtains a fresh Supabase session for the expected user and rechecks eligibility. The server uses Supabase admin recovery-link generation followed by OTP verification, neither of which sends an email. Generating a recovery credential can supersede an already requested reset for the same account; if that happens, request a new reset through the normal page.
- On used or expired links, an explicit press can queue one replacement with the same destination, at most once per person per hour. The page says it sent a replacement only after the transport accepts submission. Provider retries use the same idempotency key; no HTML or plaintext bearer is stored in the replacement queue. The audit table records the time and outcome, not email addresses, source tokens, or sessions.
- Supabase password updates (including recovery) and confirmed email changes revoke old links in the same database transaction. Dream Settings’ **Sign out everywhere** fences exchanges while revoking Supabase refresh sessions and outstanding links. A local logout does neither to other devices. A provider-admin logout outside Dream is not a substitute for this combined action; revoke links separately if taking action outside Dream. As with ordinary Supabase sign-out, previously issued access JWTs can remain valid until their provider expiry.
- Anyone who receives a forwarded email can use its password-free link to sign in as the recipient until it is used, expires, or is revoked.

To disable issuance and redemption without publishing a new build, remove the production enable flag. Ordinary destination links and normal sign-in remain available. Do not remove the migration or disable the existing password-change trigger.

## Verification

After building the web artifact, run `pnpm --filter @workspace/dream-backend run test:attendee-email-sign-in`. This uses the real browser page, HTTP handler and migrations with isolated accounts, a simulated session provider, and a capture-only mail transport. It does not alter hosted data or contact Supabase, Resend, or the matching provider. The 375 px screenshot is written to `generated-artifacts/batch-7/continue-as-mobile.png`.
