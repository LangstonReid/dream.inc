# CP-A: partial A3, provider quota rejection confirmed

## Follow-up verification: November 17, 2026, 22:17 UTC

Seven targeted retry, reservation and requeue tests passed. The owner-authorized single-operation resume of the same pass again received five 429 responses with `error.type=insufficient_quota`, after 2/4/8/16-second waits. No additional entry completed and no additional actual cents were recorded. Authorization closed, with the next eligible retry at 22:27:19.938 UTC; no retry process remains running.

Progress remains 103 pass-relabeled entries and zero scored Dream lists. Actual organization spend remains 53.453528 cents, unresolved reservations 6.397770 cents, and conservative pass commitment 31.539180 cents. Remaining pass allowance is 8.460820 cents. CP-A has not passed; D and E2 remain gated. These checks do not establish that the unapplied retry migrations or updated worker code are deployed.

## Latest checkpoint: November 17, 2026, 19:52 UTC

A3 is **not complete**. The original pass `38efb545-d95c-4159-b6ee-d58bbc577ada`, started at `2026-11-17T14:31:50.227841Z`, was preserved and resumed with a one-operation bound after offline tests. The next operation received five HTTP 429 responses. Every sanitized response body identified `error.type=insufficient_quota`, rather than a confirmed request-rate limit. This establishes the provider's quota-error category, not the account's billing balance or an explanation for why its quota is unavailable. The owner's billing placeholders were not verified.

The transport waited 2, 4, 8 and 16 seconds between the five rejected attempts. It then deferred the same checkpoint until **20:02:07.344 UTC**, ten minutes after exhaustion. This is an earliest eligible retry time, not a scheduled or automatically authorized new paid pass. No retry process remains running.

### Exact progress and spend

- Pass entries relabeled: **103 / 144**; this retry added **0**.
- Current active entries bearing the mini labeler: **104**, including one not counted as a newly relabeled entry in this pass. Do not conflate this inventory count with the pass counter.
- Dream lists rescored by this pass: **0 / 72**.
- This retry: **5 rejected requests**, **0 actual usage rows**, **5 new rejected-request reservations resolved**.
- Actual spend added by this retry: **0 cents**.
- Original organization actual-spend baseline: **28.312118 cents**.
- Current organization actual spend: **53.453528 cents**.
- Actual spend since the original baseline: **25.141410 cents**.
- All unresolved organization reservations: **6.397770 cents**, unchanged by this retry.
- Conservatively charging all unresolved reservations against this pass gives **31.539180 cents committed**, leaving **8.460820 cents** under its 40-cent cap.
- Organization actual plus unresolved reservations: **59.851298 cents**, leaving **240.148702 cents** under the 300-cent cap.
- The currently hosted, timestamp-windowed pass guard reports **30.939360 cents**, because it excludes **0.599820 cents** of unresolved pre-pass reservations. Those reservations were not released or ignored in the conservative figures above. A local migration now includes them atomically; it was **not applied to hosted Supabase**.

The original before/after gate measurement remains **140 versus 555 directed top-15 candidates**, measured before this partial relabel. It is not a completed-pass result. New-pass pairs clearing 50 / 60 / 75, reciprocal count, and the full 144-entry role/audience/modality error rate remain **not measured**. Existing score rows were not erased and must not be presented as new-pass scoring evidence.

### Safeguards implemented and checked

- All `OpenAIHTTP` instances in the same process share a three-in-flight semaphore. Labels, embeddings, scoring and introduction requests use this transport. Retry sleeps release the slot. This is **not a distributed semaphore**: multiple API/worker OS processes would each have their own three slots. A fleet-wide maximum of three requires a single paid-call process or a separately deployed distributed limiter; the paused QA scope and single bounded runner were the control for this retry.
- Five total transport attempts, with a two-second exponential floor and `Retry-After` seconds or HTTP-date support. Long waits are chunked to avoid Node timer overflow.
- Each 429 logs a structured allowlisted projection of its response body. Arbitrary messages, unknown codes/types, credentials, IDs and attendee input are not logged. Quota, rate and unknown classifications remain distinguishable.
- Explicit 4xx rejections resolve only their own reservations. Timeouts, transport uncertainty and server failures retain reservations. No unknown or historical reservation was released.
- Exhausted retries use a typed recoverable error. Worker completion routes it to a ten-minute requeue, resetting processing-attempt eligibility rather than permanently failing the job. Lease heartbeats cover long `Retry-After` waits.
- Local migration `20261117002400_provider_retry_requeue.sql` implements durable retry requeue, including superseded queued edits. Local migration `20261117002500_conservative_pass_reservations.sql` includes all unresolved organization reservations in the atomic pass guard. **Neither migration was applied to the hosted project.** Hosted worker retry behavior is not certified until coordinated deployment; no worker was started here.
- The runner checks the original pass identity/timestamp, never silently creates a fresh pass, defaults to three operations, preserves partial progress, refuses an early retry and uses an exclusive local runner lock. The confirmed retry used `--max-operations=1`. Background launches from this execution environment did not persist across shell calls and made no ledger writes; no long synchronous full-pass run or timeout kill was used.
- The communications sender indicator reuses `notificationSenderConfigured()`: preferred `NOTIFICATION_FROM`, legacy `DREAM_NOTIFICATION_FROM` fallback, with the same verified-domain validation as the sender. Missing/invalid senders do not appear configured. No sender value was fabricated and no email was sent.

### Verification and boundaries

- Full backend suite: **46 passed, 0 failed**, serial isolated SQL lifecycles. Evidence: `generated-artifacts/CP-A-full-tests.txt`.
- Backend typecheck passed. Evidence: `generated-artifacts/CP-A-retry-typecheck.txt`.
- Deterministic tests cover both Retry-After formats, exponential delays, five-attempt exhaustion, sanitized quota/rate diagnostics, unknown-spend retention, shared-client concurrency, worker recoverability beyond three job attempts, SQL ten-minute requeue, pre-pass unknown-reservation cap enforcement and sender-indicator precedence.
- Runner TypeScript syntax check and `git diff --check` passed.
- The already-running public preview rendered normally. Signed-in UI was not verified; no UI edits were made in this follow-up.

The pass authorization was closed at **19:52:07.344 UTC** and QA matching remains paused, with **0 running QA scoring jobs**. No hosted schema writes, new model selection, scorer-prompt/weight changes, actual emails, D/E advancement, history deletion, QA cleanup, push or task-completion claim occurred. Pre-existing uncommitted D work was preserved.

**Blocker:** restore provider quota/access, then have the coordinator verify deployment safety and the remaining **8.460820-cent** conservative headroom before deciding whether to resume this same pass. Do not release uncertain reservations, create a replacement pass, or treat the unrun full audit/thresholds as passing.

## Historical checkpoint: initial provider-access block

## What ran
- Captured the original hosted QA baseline before editing candidate gates.
- Changed labeling to the approved GPT-5 mini snapshot. Added six factual examples covering management versus ownership, provider versus audience, hiring versus referral, access versus introduction, talk slots, and volunteer recruitment.
- Preserved the classifier schema, scorer prompt, scorer settings and five-dimension contract.
- Applied migration `20261117001900_mvp_a_candidate_recall.sql` with the Supabase CLI. No seed files were changed by the migration command.
- Made category/modality compatibility soft weights. Eligible same-scope active entries survive absent compatibility; candidate lists remain capped at 15.
- Added atomic pass-budget enforcement, including actual usage and unresolved reservations. QA has a 40-cent pass cap and 300-cent all-time cap in addition to its existing organization budget.
- Ran the full backend suite: 28 tests passed. After the error-reporting refinement, type checking, the provider contract test, and the new reservation-release regression test passed.

## Measured candidate change
On exactly the same preexisting labels and embeddings:
- Before: 140 total returned candidates across the 72 active Dreams, also 140 after per-list top-15 truncation.
- After: 555 returned candidates, already capped at 15 per Dream.

These are directed candidate counts, not people or accepted introductions.

## What failed
The first paid pass could not obtain a label response. An initial runner preflight bug was corrected before any provider request. Subsequent attempts were rejected with HTTP 429. Both transport retries were rejected. The provider response subtype was not retained by the initial client; do not infer billing exhaustion from HTTP status alone.

No label or scoring response succeeded. No corrected pass or acceptance claim is justified:
- Entries relabeled: 0 / 144
- Dream lists rescored: 0 / 72
- New-pass pairs at 50, 60, 75 and reciprocal count: not measured
- New-pass role/audience/modality error audit: not run
- Fewer than 10 errors and at least 30 pairs at 50+: not established

## Spend and safety
- New actual cents spent: 0
- Organization actual cents: 28.312118
- Existing unresolved reservation: 0.59982 cents
- Remaining under 300-cent organization cap: 271.088062 cents
- Rejected new request reservations were released; no financial/history rows deleted.
- Pass authorization is closed. QA matching remains paused to prevent uncontrolled background paid work.
- Provider stays openai. No pair acceptance or skipping occurred. No QA removal ran.

## Next
The owner-approved retry at 2026-11-17 14:42 UTC was also rejected with HTTP 429 before any completed label. The safe diagnostic did not identify an allowlisted quota or rate-limit subtype, so the precise cause remains unknown. Actual cents remain 28.312118 and existing unresolved reservations remain 0.59982. No additional spend or progress was recorded; the same pass was closed again.

Resolve or wait out the OpenAI request limit, then explicitly resume this same zero-usage pass. The runner permits zero-usage recovery only after checking that no actual or unresolved usage exists since its original baseline. Do not create a second paid pass merely to bypass this restriction. Finish CP-A's full semantic audit and pair thresholds before marking this workstream complete or starting dependent verification.

Evidence is retained in generated-artifacts/cp-a-before.json, cp-a-after-gate.json, cp-a-current.json, cp-a-pass-1.json, cp-a-label-audit.json and cp-a-tests-final.log. The label-audit file currently contains old labels, not a completed mini pass.
