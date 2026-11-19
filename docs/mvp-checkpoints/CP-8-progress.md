# Phase 8 implementation and evidence

**Status: implemented and regression-tested. Two-way authenticated message persistence is verified, and the owner confirmed both messages appeared without refreshing. The opted-in ten-minute inbox test remains pending.**

## Later read-only verification: two participants sent messages

At **2026-11-19T06:50:35Z**, a fresh database check established that the owner had used both sides of the QA conversation:

- Owen Hart sent **Hey!** at 05:20:08Z.
- Amara Okafor sent **Yo!** at 05:32:01Z.
- Each message is stored under its respective, different participant identity. Both participants have saved read positions.
- Both participants currently have **message email opt-in disabled**. The message-nudge outbox and notification log are empty; no nudge was expected for these sends.
- AI spend remained unchanged. No additional message or preference change was submitted by the agent.

The owner subsequently confirmed that both messages appeared without refreshing. The two-way browser exchange is therefore owner-verified and corroborated by two distinct saved senders and read positions. The remote browser notebook expired, so there is no independent websocket timing trace.

At **2026-11-19T07:12:32Z**, Amara still had message emails disabled, with two messages, no message-nudge jobs and no nudge delivery records. CP-8 remains pending: opt Amara into message email, send a fresh message from Owen, leave it unread through the genuine ten-minute delay, then verify inbox receipt and thread return. Do not retroactively queue the earlier opted-out messages.

## Owner confirmations and remaining launch evidence

The owner confirmed the Langston-plus-two-participants trial, preservation of attendee answers/invite destination after email confirmation, and resolution of the intermittent final-page save error. These are owner observations, not a claim that the agent reproduced or diagnosed the original error.

A subsequent read-only snapshot at **2026-11-19T04:57:40Z** found **two completed memberships, six active Dreams and six active Gives** in Real PoD Pizza Dinner, with 17 completed jobs. It does not establish three completed attendee profiles. The organizer may not have completed an attendee membership in this room; reconcile that difference before claiming database-verified completion of the three-person trial. No additional real entries were invented or saved to resolve it.

The Thanksgiving organization's identity remains unspecified. Its 1000-cent budget was not applied to an unrelated organization. Default budgets remain 500 cents and the real-trial cap remains 100 cents. The 20-member floor and disabled real organizer digest delivery are unchanged.

## Implemented

- Migration `20261119003800_live_messaging.sql` was selectively dry-run and applied through Supabase CLI.
- A conversation is created only after mutual unlock, uniquely keyed by match. Already-unlocked introductions were backfilled without accepting any other pair.
- Migration-014 `conversation_messages` remains the message store, with conversation linkage, a participant-only `messages` projection, read tracking and durable notification log.
- Read/list/history actions validate the authenticated caller; writes remain server-only. Third parties cannot list, read, send, mark-read or subscribe to another pair's messages.
- Newest-50 history supports a stable message cursor. New messages are trimmed, stripped of HTML, stored as plain text and limited to 2000 characters. Retries are idempotent.
- Sending is serialized with consent transitions and limited to 30 messages per sender per conversation per hour. Attempt 31 receives HTTP 429 with a plain explanation.
- Existing match cards/details link Say hello to the conversation. Contact email remains plain text, not a mailto action.
- Existing Messages screens show sorted previews, unread counts, optimistic sending, Enter/Shift+Enter, older-message loading, focus-aware mark-read, safe clickable links and an empty-thread introduction with matched Dream/Give text. No counterpart read receipts are exposed.
- Supabase realtime publication includes `conversation_messages`, `conversations` and `conversation_reads`. Subscriptions clean up on unmount; reconnect rehydrates. A connection indicator distinguishes Live from reconnecting, with periodic recovery reads.
- Opted-in unread messages queue mail for ten minutes later. Reading before dispatch suppresses it. One email covers the newest unread preview and count; recipient/conversation cooldown is 60 minutes.
- Message nudges use the existing verified sender, host display name, organizer reply-to, stable Resend idempotency key, persisted retry payload, `message_log` and delivery/bounce webhook reconciliation.
- The legacy worker's claim function excludes new message nudges. Only the updated dispatcher claims them, preventing the older live build from sending an obsolete template during rollout.
- Verified account deletion redacts that sender's retained bodies to `Message removed`, clears queued mail payloads and leaves a closed, non-identifying thread for the surviving member. The rest of existing entry/profile erasure remains intact.

## Regression

**102 automated test cases/suites passed across the repository:**

| Group | Passed |
|---|---:|
| Backend, SQL, worker and notification cases | 78 |
| Frontend source regression cases | 14 |
| Frontend standalone regression suites and fixture cases | 9 |
| Generated capture contract regression | 1 |

Workspace typecheck, production-style workspace build, final frontend build, copy policy, server database boundary, configured-key client-bundle isolation and diff whitespace checks passed. Both preview services were restarted after the batch.

The first broad run exposed two historical budget tests that skipped digest migrations but still attempted dependent completion-mail migrations; their historical setup now skips those dependents too. The server-boundary check exposed direct queries in the earlier signup-receipt dispatcher; they were moved into the existing data layer and its focused tests passed again. The extended frontend run also corrected a stale demo-start assertion and allowed pure Node tests to import the frontend client without a Vite environment. No scorer prompts, weights or paid budgets were changed.

Isolated SQL tests cover consent gating, third-person API/RLS denial, idempotent sending, HTML stripping, unread/mark-read, pagination, not-before-ten-minutes dispatch, read suppression, three-message batching, hourly cooldown, rate 31 and real account-deletion redaction with retained history. Time adjustments occur only inside the isolated test database, never in the live QA acceptance test.

## Initial browser evidence before the owner test

The first QA session authenticated normally and was freshly verified against the intended Owen/Amara match. Say hello navigated to:

`/messages/9a217801-c96c-49c0-a793-cdf1b4f8e765`

The existing thread rendered its matched texts, composer, email preferences and **Live** connection indicator. Screenshot evidence: `axgl01`, `3yvdbz`; preserved first-session screenshot: `knt8r9`.

The shared browser handoff continued to target the original primary context instead of the isolated second context. The first legitimately authenticated browser state was preserved internally in another context, without printing tokens, minting a session or using an administrator login. The original primary tab was then prepared for the second normal sign-in. That handoff **timed out**. A handback or timeout is not proof of authentication.

The owner then completed the two-way exchange described above. Still unverified: real ten-minute nudge dispatch and inbox receipt, email-link unread clearance, and screenshots/logs for those actions. There is no actual nudge email body to report yet.

For the remaining inbox test, keep Amara unfocused and the fresh message unread for a genuine ten minutes; never edit read times or queue times for acceptance. Owner inbox participation is needed for actual receipt and the email-link return.

## Current numbers and spending

The read-only evidence collector is `pnpm exec tsx scripts/phase8-evidence.ts`. Its output is saved under ignored `generated-artifacts/phase8-evidence.json`; it does not call any provider.

| Founder dinner saved pair summaries | Count |
|---|---:|
| Total | 230 |
| Headline 50+ | 171 |
| Headline 60+ | 164 |
| Headline 75+ | 141 |
| Reciprocal | 65 |

The original CP-2 free-correction comparison was 19/14/8 with one reciprocal before, and 162/158/138 with 64 reciprocal after. Later already-authorized corrections account for the current saved snapshot. Phase 8 did not rescore it.

- **Phase 8 paid AI calls: zero. AI cost: 0 cents.**
- Aggregate actual ledger: **126.485947 cents**.
- Actual before the finish specification's first paid Founder dinner pass: **69.775448 cents**.
- Actual since that pass began: **56.710499 cents**. Phase 1 was no-paid work; this is the available ledger boundary for the finish effort.
- Unresolved reservations: **9.329495 cents**, retained, not reported as actual spend.
- Real trial actual: **4.497725 cents**, included in the aggregate.

These are timestamped snapshots, not a promise that later owner onboarding cannot add spend.

## QA pair delivery evidence retained

Match `7d7701fe-f981-4838-b1f6-56883a6068c8`:

| Email | message_log id | Status |
|---|---|---|
| First introduction | `0ef5d6b8-2e6b-4333-b919-228f68348fb4` | delivered |
| Second introduction | `42f2d7c2-b4a8-427f-8875-783ec69d3e66` | delivered |
| First mutual introduction | `7d40b0d0-9519-43e7-90c8-9683aa6bc814` | delivered |
| Second mutual introduction | `b5d190fe-00fc-46c6-9714-73380943cca9` | delivered |

Both mutual introduction receipts and capacity-once evidence remain in [CP-3/CP-4](CP-3-and-CP-4.md). No new message nudge log exists before the pending test.

## Commands and final-handback limitations

**Do not execute cleanup:** the owner has not authorized it. The existing `pnpm qa:remove --confirm` is guarded for **Dream QA only**, not a validated Founder dinner cleanup command. Both fixtures remain intact. A safe Founder dinner removal command is still a limitation, not something to guess or run.

Budget preview, substituting a positively identified organization and its current budget:

```sh
pnpm exec tsx scripts/set-org-budget.ts \
  --organization ORGANIZATION_UUID --name "EXACT ORGANIZATION NAME" \
  --from CURRENT_CENTS --cents 1000
```

Only an explicitly authorized change adds `--confirm`. The command verifies identity and current budget and preserves actual plus unresolved liabilities.

The updated application still needs owner publishing for unattended live message dispatch. The new database migration is live; this does not publish the updated application. Do not declare CP-8 passed from a preview connection indicator or unit tests.

[Runbook](../runbook.md) · [Three-minute demo](../demo-script.md) · [Known limitations](../known-limitations.md) · [Earlier email template bodies](CP-C.md) · [CP-2 comparison](CP-2-free-correction.md)

The final requested collection of actual nudge body, two-client thread/inbox screenshots and completed notification logs cannot be supplied until the pending acceptance runs. Earlier template examples are not substituted for actual delivered-message evidence.
