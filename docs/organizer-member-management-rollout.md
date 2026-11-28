# Organizer member management

## Rollout

1. Review and apply the additive migration `supabase/migrations/20261128004500_organizer_member_directory.sql` to the intended Supabase project before publishing the new application.
2. Read back the three new tables, the two organizer RPCs, the membership acceptance trigger and the account-erasure redaction trigger. The tables have RLS enabled and no direct anonymous or authenticated grants. Only the server's service role can call the organizer RPCs.
3. Publish separately after approval. This work does not publish or apply changes to the hosted database.

No new secrets or Auth settings are required. Explicit invitation and resend actions reuse the existing verified sender, application origin and Resend connection. Applying the migration does not send emails. There is no automatic invitation dispatcher or automatic resend.

Mail delivery still requires the existing `NOTIFICATION_FROM` (or `DREAM_NOTIFICATION_FROM`) verified dream.inc sender and `DREAM_APP_URL` HTTPS origin. Missing configuration is rejected before reserving an invitation; this work does not change these settings or enable delivery globally.

## Behaviour

- People includes joined members, unfinished memberships and explicitly tracked pending invitations.
- An original invitation records the recipient, community, inviter and original date. Pending invitations are shown until the recipient joins that same community or the organizer removes the invitation.
- Only a pending invitation can be resent. The server serializes changes, enforces a one-minute recipient cooldown and a 100-delivery hourly community limit, and reuses the delivery idempotency key when a previous submission is uncertain.
- Removal sets that community membership's departure date, pauses its active entries, withdraws outstanding suggestions and cancels pending community notifications. It retains the Dream account, other memberships, entries, past introductions and messages. It is not an account deletion or a permanent ban from a public join link.
- Hosts and organizers cannot be removed through this action.
- Both demo packs use browser-local state. Demo invitation, resend and removal never call the live endpoints or send mail. Tour seed reset also restores these local changes.

## Data limitations and privacy

- Old invitations were not individually tracked. Their historical invitation dates are not backfilled or guessed.
- Last activity means the latest recorded sign-in, entry update, message or join, not a claim that someone is currently online.
- Introduction counts are accepted introduction records in the selected community, counted once per pair.
- Dreams helped counts saved fulfilled Dream entries. Attribution of help to another person was not previously recorded live, so People helped shows **Not recorded**, rather than an invented zero or a score-based guess.
- Only explicitly shared contact links are returned. Private resume files and raw background text remain private. Photos use an available shared photo URL, with initials as the fallback.
- Account erasure also redacts matching invitation contact details and cancels their unsubmitted deliveries.
- Legacy fictional profiles may have fewer than three saved entries. The overview shows every supplied entry without inventing missing ones.

## Checks

Run the scoped offline database and template tests with:

```sh
pnpm --filter @workspace/dream-backend exec tsx --test --test-concurrency=1 tests/community-members.test.ts
```

These use isolated PostgreSQL/WASM fixtures and never connect to the hosted project or submit mail.
