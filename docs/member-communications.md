# Member introductions and conversations

## Activation after merging

This task adds `20261115001400_member_communications.sql`. It is exercised by
the isolated PostgreSQL test harness; it is **not** automatically applied to
the shared hosted Supabase project by task merges.

Use the existing operator migration procedure (`pnpm db:plan`, then
`pnpm db:push`) against the intended environment after approving the plan.
Never run the original Drizzle scaffold against Supabase. Keep the existing
`DREAM_RELATIONAL_BACKEND=true` configuration for live mode.

Email uses the existing Resend connection through the Replit connectors SDK.
Set the non-secret `DREAM_NOTIFICATION_FROM` to an address on a verified
Resend domain. No sender is guessed. Without it, the UI labels email delivery
unavailable and outbox rows fail explicitly. Deployment hosts must have access
to the Replit connector runtime; otherwise submission fails explicitly.
No real emails are sent by automated tests. Inbox delivery has not been
verified against a real recipient; `submitted` only means provider acceptance.

The user chose to continue without connecting a text provider. SMS is disabled
and labeled unavailable, rather than recording a false delivery success.

## Behavior and privacy

- Existing organizer-approved, relevance-ranked pairs create one introduction
  visible to both active participants. Each must independently accept.
- Messages, consent, reports, and opt-in preferences are stored in Supabase.
  Demo routes remain fictional and use local storage; live routes never do.
- Sending is transactional, limited to 20 messages per sender per minute,
  and keyed by a client-generated retry identifier. A lost HTTP response
  can be retried without creating a duplicate message.
- Blocking/reporting immediately closes the conversation. Reports go only
  to active organizers/hosts in that community. Resolving a report does not
  reopen the conversation or override either member's consent.
- Organizers review reports at `/org/moderation`, reached through **Member
  reports** in the organizer navigation. This authenticated route is separate
  from the intentionally unavailable live `/admin` pages. Non-organizers
  receive no reports and cannot resolve them; server checks enforce this.
- Withdrawal or leaving a community prevents further message access.
- The matching desk links to real community suggestions and moderation.
  Cross-community manual introductions remain disabled because neither a
  client-selected role nor membership in one room grants access to another.
- The latest 200 messages per conversation are displayed. Older records remain
  stored; historical pagination is not part of this delivery.

## Email queue

Email consent is separate from in-app acceptance and is **off by default**.
Members can opt into new introductions and/or new messages from Messages.
Alerts are generic: no names, profile prose, message bodies, or contact details
are sent to the email provider except the recipient email address.

Inserting an approved match or message transactionally queues opted-in alerts.
The API and existing worker drain bounded batches with a two-minute lease.
Before submission, the worker rechecks preferences, membership, blocking, and
consent. Provider requests carry a stable idempotency key. Failed notifications
remain visible separately from saved messages; a member can retry their own
failures up to five attempts within 23 hours. Unknown submissions older than
that require operator investigation, not an automatic duplicate send.

A consent withdrawal can race an already submitted generic notification:
it prevents subsequent sends, but cannot recall an email already handed to
the provider. Provider delivery and bounce webhooks are not yet implemented.

## Verification

`pnpm --filter @workspace/dream-backend exec tsx --test tests/communications.test.ts`
creates an isolated database, applies every migration, approves a real pair,
and independently reads the inbox as both participants. It checks mutual
consent, durable messages, idempotency, unauthorized access, opt-in queues,
withdrawal, reporting, moderation, departure, and direct-table denial.
