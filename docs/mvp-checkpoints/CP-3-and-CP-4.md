# CP-3 and CP-4: partial verification, blocked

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
