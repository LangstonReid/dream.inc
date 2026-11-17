# CP-C: transactional notifications

## Result

Local C acceptance passed, including shared webhook registration. Hosted activation and delivery verification remain blocked by owner configuration. Read-only Resend inspection confirmed `dream.inc` is verified with sending enabled. No hosted migration was applied, no message was sent, and no paid operation ran. No project task is marked complete.

Workstream C spent **0 cents**. The cumulative project spend was not queried or reset; the coordinator retains the existing ledger and budget.

## What ran

- `pnpm --filter @workspace/dream-backend exec tsx --test --test-concurrency=1 tests/mvp-notifications.test.ts tests/worker.test.ts tests/communications.test.ts tests/schema.test.ts`
- `pnpm --filter @workspace/dream-backend run typecheck`
- `pnpm --filter @workspace/dream-backend run build` (TypeScript/declaration emit only, to refresh the backend package export for the API typecheck; no server started)
- `pnpm --filter @workspace/api-server run typecheck`

Latest results: **11 tests passed, 0 failed**; backend and API-server typechecks passed. Backend TypeScript/declaration emit passed. Latest test evidence: `generated-artifacts/CP-C-registration-tests.txt`. Typecheck/configuration evidence: `generated-artifacts/CP-C-typecheck.txt`, `generated-artifacts/CP-C-registration-checks.txt`, and `generated-artifacts/CP-C-config-inspection.json` (Git-ignored).

An intermediate combined run (`generated-artifacts/CP-C-tests.txt`) passed 10 tests and failed the existing communications test's old post-decline thread expectation while B was updating that contract/test concurrently. C-owned tests stayed green in a focused 9/9 run (`generated-artifacts/CP-C-focused-tests.txt`). After B's existing test update appeared, the same combined command passed 11/11. No B-owned file was edited to obtain that result.

Tests use offline transport doubles and isolated PGlite, serially, one database lifecycle per SQL test file. Coverage includes:

- Exact subjects, private first-name templates, contact/link/phone redaction from pre-consent prose, and full details only in the introduced template.
- Host from-name, organizer reply-to, stable Resend idempotency keys, transport failure and status-write failure isolation.
- Existing legacy sender configuration reuse, canonical sender precedence, foreign sender rejection and HTTPS origin validation.
- Durable match/type/person uniqueness, repeated discovery, lease exclusivity, submitted-send exclusion, and an attempted duplicate log insertion.
- No discovery before `intro_text`; no introduced mail after a single yes; two introduced recipients after unlock; no mail for a declined match.
- Reminder eligibility at 72 hours, only for the unanswered side, once-only dedupe, backoff, and refusal of a fourth attempt.
- Valid Svix HMAC verification, rejection of altered payloads/IDs, expired signatures and parsed bodies; persistence failure returns 503.
- Delivered and bounced persistence, duplicate and reordered events, a webhook before provider-response persistence, and terminal bounce precedence.
- Notification failure followed by a successful next scoring claim; existing scoring-before-notification ordering.
- Communications regression and full local migration/RLS installation.

## The three email bodies, verbatim

Below are the exact rendered text bodies for the fixed offline test fixture, not real recipients or inbox observations. Runtime values are the event host, participant names, saved reason and matched version texts. The HTTPS Matches link is configured with `DREAM_APP_URL`. The initial and reminder layout also contains a **View Matches** button pointing to the same URL. Both introduced recipients receive the same body.

### 1. Organizer acceptance

Subject: `Morgan thinks you two should talk`

```text
I think you and Jordan should talk.

You both care about making neighborhood gardens thrive.

Review your introduction on Dream:
https://dream.example.invalid/matches

Morgan
```

### 2. Mutual acceptance

Subject: `You're introduced: Avery and Jordan`

```text
Avery Rivera: avery@example.invalid
Jordan Chen: jordan@example.invalid

You both care about making neighborhood gardens thrive.

Avery Rivera's Dream:
Start a neighborhood garden.

Jordan Chen's Give:
Help plan a community garden.

Avery, as the dreamer, why not write first?
```

### 3. Pending reminder

Subject: `Still want to meet Jordan?`

```text
You have an introduction to Jordan waiting for your answer.

You both care about making neighborhood gardens thrive.

Say yes or pass on Dream:
https://dream.example.invalid/matches

Morgan
```

## Implementation and integration contract

- Migration reserved and checked in as `20261117002100_mvp_c_notifications.sql`. It is additive and has **not** been applied to the hosted project.
- The existing Resend connector SDK transport is reused. `NOTIFICATION_FROM` must be the chosen bare mailbox on the verified `dream.inc` domain; its display name is supplied from event branding/host. The established `DREAM_NOTIFICATION_FROM` remains a compatible fallback if the canonical key is unset, validated against the same domain restriction. Operators need only one sender key, not both. Reply-to uses the event owner's email, or the accepting organizer for a non-event scope. There is no unverified sender fallback.
- B owns consent, durable match creation, intro writing and capacity. Discovery reads only that state: ready `intro_text` for initial notifications, `unlocked_at` and both acceptances for introduced notifications. Both participants must remain active members; declines and blocks cancel eligibility. Optional conversation alerts retain their separate opt-in behavior.
- Every attempted provider send first gets a durable `message_log` row. Its provider ID and `submitted` status mean provider acceptance only. Only a verified webhook changes it to `delivered` or `bounced`.
- Provider keys remain stable across leases and retries. Three attempts maximum, automatic exponential backoff, no ambiguous replay outside the 23-hour safety window within Resend's 24-hour idempotency retention.
- Webhook events are retained even if they precede provider-response persistence. Event IDs dedupe durably; bounce is terminal; provider-scoped transaction locks serialize webhook/response reconciliation. No message history is deleted.
- Shared worker ordering already claimed scoring first and isolated dispatch errors; retained unchanged and covered by the new next-claim regression test.
- D digest is intentionally not implemented. Its future handler must use its own organizer/event dedupe identity, not the match/type/person key. `NotificationTransport` and `NotificationDependencies` expose the existing transport and offline injection boundary.

## Configuration and unverified work

The shared backend export and Express raw-byte POST `/api/notification-webhook` registration are now implemented. The route is before `express.json()`, with a 250kb limit. The additive Vercel entry at `api/notification-webhook.ts` also disables body parsing and exports the same handler. No B-owned file was edited.

Read-only configuration inspection used the documented environment-secrets and connected-integration skills:

- Resend `GET /domains` returned HTTP 200: `dream.inc`, status `verified`, sending `enabled`. No email send or webhook subscription was performed.
- The environment inspection showed no configured `NOTIFICATION_FROM`, legacy `DREAM_NOTIFICATION_FROM`, `RESEND_WEBHOOK_SECRET`, `DREAM_APP_URL`, `APP_URL`, `SITE_URL`, `PUBLIC_URL`, `REPLIT_APP_URL`, or `VERCEL_PROJECT_PRODUCTION_URL`. Secret existence only was requested/reported; no secret value or production inbox was printed.
- Repository convention already supports `DREAM_NOTIFICATION_FROM`; the sender resolver now reuses it rather than requiring a duplicate configuration.
- No trusted server-side canonical application URL helper or configured URL was found in the repository/environment inspection. Browser-origin auth/invite helpers are not available to the background worker and are not used as a URL authority. A read-only lookup of the exact Vercel project named by the existing configuration script did not find that project in the connection's default account/team scope; this does not establish whether another deployment/project exists. No domain is guessed from test fixtures, UI mock copy or development preview variables.

Domain verification is observed. The selected sender mailbox and real delivery are not yet exercised.

Required coordinator integration:

1. Review/apply the additive migration through the normal Supabase CLI process after coordinated approval.
2. Choose the actual sender mailbox on the verified `dream.inc` domain and configure **one** of `NOTIFICATION_FROM` (preferred) or the established `DREAM_NOTIFICATION_FROM` server-side. Host display name and organizer reply-to are read from saved event data; they need no extra environment keys. The older optional Messages availability indicator still checks the legacy key only in `data/communications.ts`; that unassigned file was not changed. If only the canonical key is chosen, the coordinator should align that existing indicator with the sender resolver rather than set a duplicate key merely to satisfy the indicator.
3. Supply the owner-confirmed canonical HTTPS application origin as `DREAM_APP_URL`, available to both worker and API deployment. It is needed because no trusted existing server URL source was found; do not substitute the development preview origin. There is no new Resend API-key requirement: the existing connected transport is reused.
4. When authorized, configure the canonical origin plus `/api/notification-webhook` as the Resend webhook URL for `email.delivered` and `email.bounced`, and save that endpoint's signing secret as server-side `RESEND_WEBHOOK_SECRET`. This registration remains explicitly unperformed. Existing code registration requires no further shared-file edits.
5. Ensure the existing worker runs normally. No workflow was started, restarted or inspected here.
6. During authorized E2, observe actual inbox receipt or verified delivery rows. Provider acceptance is not delivery.

No browser check was applicable to this backend-only work; no UI files changed. Full project regression, hosted deployment, real delivery and E2 remain for the coordinator/verification workstream. Do not advance on the assumption that these unrun checks passed.
