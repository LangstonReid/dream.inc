# CP-3 and CP-4: bounded recovery checkpoint

## CP-4 closure, November 18, 2026

**CP-3 passed. CP-4 passed.** This closure supersedes the earlier open-checkpoint descriptions below.

### Attendee observations, supplied by the owner

The owner verified Owen's waiting state after Amara's yes: first name and reason only, with no surname, email or links. After Owen agreed, both attendees saw Introduced with contacts. The owner additionally confirmed the Introduced state offers no second yes button. These are owner observations, not testing-agent screenshots; no missing screenshots have been fabricated.

### Hosted evidence

Fresh read-only evidence for match `7d7701fe-f981-4838-b1f6-56883a6068c8`:

- Amara agreed at `2026-11-18T17:42:31.202433Z`.
- Owen agreed at `2026-11-18T17:44:25.071447Z`.
- Both `unlocked_at` and `capacity_counted_at` are `2026-11-18T17:44:25.071447Z`.
- The matched Give's `capacity_used` is **1**. Its current paused state reflects exhausted contribution capacity, not loss of the completed introduction.
- Both initial introduction emails remain webhook-delivered with one attempt each.
- Both mutual-introduction emails are webhook-delivered with one attempt each:

| Type | Provider ID | Webhook delivery timestamp |
| --- | --- | --- |
| introduced | `01a1efc2-8f1d-70e0-b538-5ace5743bcba` | `2026-11-18T17:44:28.732Z` |
| introduced | `01a1efc2-9601-7090-b4db-b1891c73ce66` | `2026-11-18T17:44:30.284Z` |

### Repeat-accept verification

The isolated authenticated API regression exercises the real `handleCapture` handler and migrated database functions, replacing only the Supabase HTTP transport. After mutual consent and notification discovery, repeated `accept-intro` requests from **both** participants return HTTP 200 with the identical response. The stored match, unlock and capacity timestamps, capacity **1**, notification rows, message-log rows and scoring-job rows remain unchanged after repeated notification discovery. No hosted session was minted and no live email or paid request was needed for this check.

Command: `pnpm --filter @workspace/dream-backend exec tsx --test --test-concurrency=1 tests/accounts.test.ts tests/mvp-consent.test.ts`

Result: **2 passed, 0 failed**, covering the authenticated API repeat and the consent/privacy/capacity lifecycle. The earlier full 67-test, typecheck, build, copy and bundle checks are recorded below; the new focused assertions extend that API regression.

### Additional reason-privacy protection

Completion checking identified that contact information embedded in a free-text reason could bypass field-level privacy. Forward migration `20261118003300_private_attendee_reasons.sql` now sanitizes both pending Matches explanations (including fallback score reasons) and inbox reasons, removing participant surnames, email addresses, HTTP/www links and phone-like numbers before consent. After unlock, authorized participants retain the original reason. Stored history is not rewritten.

Expanded lifecycle regressions embed private details in saved reasons and verify both participants' pending and one-sided-consent projections, score fallbacks and post-unlock restoration. The full **67-test backend suite**, workspace typecheck, copy check and configured-key bundle isolation passed after this change. The migration was dry-run and then applied to hosted Supabase through the CLI. A hosted read verified the existing unlocked QA match still appears in both Matches and inbox, with capacity still **1**. No app republish or paid provider call was required for this database-side correction.

A subsequent check also identified the authenticated raw-table route. Forward migration `20261118003400_private_pending_match_rows.sql` was applied to hosted Supabase: pending and one-sided match rows are no longer directly readable by attendees, while organizer access and authorized post-unlock participant access remain available. The consent regression now exercises actual authenticated-role SELECTs with participant identity claims, not only service RPC projections. That expanded regression passed after the live migration was prepared.

### Sidebar name investigation

The two fixture people's relational display names remain Owen Hart and Amara Okafor. Both linked authentication accounts contain first/last-name metadata Langston Reid, while their saved account-profile first/last-name fields are absent. The live attendee sidebar reads the current signed-in account's profile name, falling back to that same account's authentication metadata. It does not read the event owner's name in live mode.

Therefore the reported label is a **QA identity-source naming inconsistency**, not organizer identity leakage. No authentication identity or fixture person was renamed during this read-only investigation.

No AI cents were spent closing CP-4. Cleanup was not run and the provider remains openai. Remaining launch-readiness and messaging work is covered by Task #31, not claimed complete here.

## Current result after approved recovery

This section supersedes the historical pre-recovery findings below.

- All 12 relabels completed within **3.06115 / 5 cents**. Seven returned `work`; five still returned `conversation` against the reviewed expectation. This is reported, not used as a CP-2 gate. The final three used a 4096-token ceiling; the prompt, schema and model were unchanged.
- New-tuple scoring was restricted to those exact 12 Dreams, with cached judgments retained. Completed within **2.169975 / 25 cents**.
- The one selected introduction explanation completed within **0.017 / 3 cents**, using the new exact-match authorization. The original scoring pass remained closed.
- Total corrective work including that explanation: **5.248125 cents**.
- Pair counts: **171 at 50+, 164 at 60+, 141 at 75+, 65 reciprocal**, 230 total summaries.
- Aggregate QA actual **121.988222 cents**, historical unknown reservations **6.397770 cents**, committed **128.385992 cents**, remaining **171.614008 cents** under the aggregate 300-cent cap. No historical unknown liability was released.
- Both initial introduction emails have webhook-confirmed `delivered` message-log rows, one attempt each. The owner subsequently confirmed **both inboxes received** the first introduction email. Attendee consent remains a separate observation.
- Founder dinner now uses the owner-confirmed `America/Los_Angeles` timezone. Hosted dry run at the 9am boundary produced two organizer previews, each containing 157 pairs at the then-current band 60. No Founder configuration issue remained and no real digest was sent.
- The live organizer browser saved band 50, then 75, then restored 60, each with the success toast. Observed active/waiting counts were **171/170**, **141/140**, **164/163** respectively; no floor additions. The one decided card was retained at every band. Source screenshots: `p88fny`, `9hddj6`, `mlaguo`; setting confirmations: `onqlps`, `x4sn3e`, `414mws`.
- Workspace typecheck, all **67 backend tests**, copy policy, server boundary, production-style build and configured-key bundle isolation passed. The API workflow restarted cleanly after the source changes.
- Current top-ten texts, dimensions, reasons and delivery evidence: `generated-artifacts/CP3-CP4-corrective-audit.html` and companion JSON. Current digest evidence: `generated-artifacts/CP3-hosted-digest.json`.

**CP-3 implementation and band/digest verification passed. CP-4 remains open:** the real two-inbox consent, privacy, mutual introduction, capacity-once and repeat-yes observations have not yet been completed. Before consent, both acceptance timestamps and unlock/capacity-counted timestamps were null; the selected Give had `capacity_used=0`.

### Current CP-4 blocker

The attendee takeover returned control without an authenticated attendee session. The separate attendee context remained at the sign-in screen, while the organizer context was authenticated. A different approach prepared the original primary tab by signing out normally and opening the attendee sign-in route; the subsequent takeover was not approved. No further takeover was requested.

The testing agent performed no attendee consent, profile edit, auth bypass, session minting or second organizer acceptance. The owner confirmed receipt in both first-email inboxes after the sign-in handoff stopped.

A subsequent hosted read found **Amara/B consented at 2026-11-18T17:42:31Z**, outside the testing agent's reported actions. Owen/A had not consented, `unlocked_at` and `capacity_counted_at` remained null, and the selected Give's `capacity_used` remained 0. The owner was asked to hold the second yes for the one-sided privacy check. Browser confirmation of this waiting state is still required; a database timestamp does not establish that UI contact privacy was observed. CP-4 then needs Owen/A's normal sign-in and second yes, owner receipt of both mutual-introduction emails, and the idempotency/capacity checks.

Recovery source and evidence were pushed to `next` at commit `053a762`. The worker's published default behavior did not need to change for the operator-only smaller-label option; the hosted migration and separately bounded operator calls executed successfully.

### Historical pre-recovery checkpoint

## Published worker

On November 18, 2026, the public production health endpoint returned provider `openai`, API matching revision `score-total-k30-v1-20261118`, the identical worker revision, and external organizer digest delivery disabled.

## Capped corrective pass

- Relabeled 9 of the exact 12 reviewed feedback Dreams.
- Actual incremental spend: **2.301475 cents**. No open corrective reservations.
- Five returned modality `work`; four still returned `conversation`. Relabel execution is not a claim that every audited mistake was corrected.
- The next maximum-cost request reservation would exceed the independent 5-cent cap. The guard rejected it before a provider call. The authorization was closed; the failed checkpoint was retained.
- No new-tuple scoring ran. Its separate 25-cent allowance was not opened or spent: the prepared runner requires all 12 relabels first.
- Existing unchanged-text judgments and embedding hashes were preserved by the runner. Pair summaries were rebuilt from saved scores after the partial relabel, with no provider calls.
- Current Give-only person pairs: **162 at 50+, 158 at 60+, 138 at 75+, 64 reciprocal**, 209 total pair summaries. CP-2's amended 30-pair gate remains passed.
- The existing top-ten saved-score texts, dimensions, and reasons remain in [the free correction report](CP-2-free-correction.md). No new scorer judgments were obtained in this pass.
- Aggregate QA actual: **119.041572 cents**; unresolved historical reservations: **6.397770 cents**; committed: **125.439342 cents**; remaining under 300 cents: **174.560658 cents**. Historical unknown liabilities were not released.

## CP-3

Normal organizer browser authentication succeeded. The real Founder dinner Matches page rendered at saved band 60. After rebuilding summaries it displayed 158 active cards.

One exact pair was accepted once through its row-level UI: **Owen Hart and Amara Okafor**, reciprocal headline 106, directed scores 98 and 94. The reciprocal bonus is existing behavior; the directed server totals remain within 0 to 100. Its persistent organizer status changed from Suggested to Intro sent. There were then 157 waiting suggestions plus this one decided card. No other pair was accepted or skipped.

Before that acceptance, eligible counts at bands 50/60/75 were 162/158/138, with no floor additions. Following acceptance the same population comprises 161/157/137 suggestions plus one retained decided card at each band. The all-five-status and below-band-floor tests passed offline; only Suggested and Intro sent have been observed for this actual hosted fixture. Saved-band UI switching and the later live consent statuses are not claimed as verified.

The hosted digest dry run was read-only and returned no drafts, with explicit `missing_event_timezone` configuration issues. Founder dinner has no configured event timezone. No timezone was guessed or persisted. Offline scheduling tests cover 9am, DST, bands, zero-result exclusion and deduplication. No real digest was sent. CP-3 is **not fully passed**, pending the event timezone and completed live evidence.

## CP-4

The two synthetic fixture people were mapped only to `QA_INBOX_A` and `QA_INBOX_B`, after checking distinct valid inboxes, absence of conflicting people, unlinked fixture identities and paused Founder scope. No auth user/session was created, no password was handled and no existing real identity was merged.

Organizer acceptance succeeded in the testing browser. Persisted match ID: `7d7701fe-f981-4838-b1f6-56883a6068c8`.

At the post-acceptance read:

- `accepted_at` was set.
- Both attendee acceptance timestamps were null.
- `unlocked_at`, `capacity_counted_at`, and `intro_text` were null.
- There were **zero message_log rows for this match**. Delivery is not verified.

The first emails are blocked before dispatch: the introduction explanation must be written first, but the original Founder paid pass is closed. Its paid `why` operation is not allowed by either corrective stage. The inline acceptance safely retained the match and queued a durable retry. The QA scope remains paused, so no broad queued relabel/scoring work was enabled. The organizer's Intro sent label describes lifecycle state, not provider acceptance or inbox delivery.

The owner was notified immediately when organizer acceptance succeeded, then informed that no first email had actually been sent. The browser stopped before attendee consent. Waiting-state privacy, both real inbox deliveries, mutual introduction, capacity-once behavior and repeated-yes idempotency therefore remain **unverified**, not passed.

No duplicate accept, substitute pair, fabricated introduction, manual consent write, or budget bypass was used.

## Regression and remaining work

Workspace typecheck, all **65 backend tests**, copy policy and server boundary checks passed. The first root build attempts lacked artifact build environment configuration; these are not application test failures. The final build passed with `PORT=5000 BASE_PATH=/ pnpm run build`; the subsequent `pnpm run check:service-role-bundle` also passed, including the configured-key isolation check. Evidence: `generated-artifacts/CP4-build.txt`. The real organizer screenshot `ef3pz1` visibly shows the selected pair's Intro sent pill.

Remaining blockers:

1. Finish three labels within an explicitly safe maximum-output reservation policy or receive amended authorization. Do not increase the 5-cent cap silently.
2. Run only missing candidate tuples within the separate 25-cent cap after the relabel checkpoint is complete.
3. Authorize a separately bounded introduction explanation operation; do not reopen the original scoring pass or charge it to label/scoring authorization.
4. Confirm Founder dinner's actual IANA event timezone for the digest preview.
5. Continue the same testing browser through real inbox handoffs, one-sided privacy, mutual consent and idempotency, then report webhook-delivered rows.
6. Push verified changes to `next`; record the resulting commit in the chat handback.

CP-3 and CP-4 remain open. This report does not claim MVP readiness.
