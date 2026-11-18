# CP-A: A3 stopped on invalid scoring output; semantic acceptance failed

## Latest execution: November 18, 2026

**Do not advance to D.** The original paid pass was resumed after checking the published health response and deployed 60-cent cap. Its remaining labels completed, but scoring stopped at **01:03:44 UTC** on invalid provider output. The full 144-entry semantic review also fails acceptance independently of that interruption. No replacement pass was created.

### 1. Published configuration and complete label inventory

- Live `https://live.dream.inc/api/healthz` returned provider `openai`, both revision fields `openai-retry-v2-20261117`, and digest gate **false**.
- Preserved pass `38efb545-d95c-4159-b6ee-d58bbc577ada`, original start `2026-11-17T14:31:50.227841Z`, organization actual baseline **28.312118 cents**, pass cap **60 cents**, organization cap **300 cents**.
- **144 active entries, 24 people, 144/144 current mini/version-4 labels.** This pass newly relabeled **143 entries**; one already had the target labeler/version before its counter began. The restored-credit resume completed **40 label calls**, moving the pass counter from 103 to 143. No entry is missing from the 144-entry inventory.
- Execution used small resumable bounds of 1, 3, 10, 13 and 15 operations, each closing authorization and saving progress. No unbounded full-pass synchronous run, lingering background process or timeout kill was needed.

### 2. Stage A recall and hard exclusions

- Isolated gate change on the same pre-relabel labels/embeddings: **140 before, 555 after**, already top-15 capped.
- Final mini-labeled snapshot: **808 directed candidates**, **maximum K=15**, **16 zero-candidate Dreams**. The 808 figure also reflects changed labels; it is not an isolated gate-effect measurement.
- All 808 returned candidates passed read-only checks: **0 same-person, 0 inactive, 0 exhausted-capacity, 0 geo-rule violations**.

### 3. Role factuality: 31 / 144

Every entry's WHAT, WHO, SELF, PROOF, applicable person arrays and modality was manually reviewed. Role includes Dream helper/self and Give provider. Unsupported professions, ownership/volunteering status, and provider-recipient swaps count as errors; supported broader aliases are allowed. This is not an exact tag-string equality test.

Role errors remain in **31 entries (21.53%)**. Examples include managers labeled owners, recipients labeled providers, and translators labeled volunteers without evidence.

### 4. Audience factuality: 18 / 144

Audience means the Give recipient established by WHAT plus WHO, not the resource being offered or a person inferred from the topic.

Audience errors remain in **18 entries (12.50%)**. Examples include volunteer teams labeled as their own recipient, documentary collaborators replaced by gardeners/nonprofit founders, and ceramics recipients labeled beginner runners.

### 5. Modality, structural checks and full semantic verdict

- Modality errors: **16 / 144 (11.11%)**. Purchases/partnerships, teaching sessions and translation deliverables remain misclassified.
- Deduplicated union: **54 erroneous entries / 144 (37.50%)**. The fewer-than-10 requirement **fails**. Even the 16 modality errors alone exceed it.
- All **144 entries have explicit reviewed dispositions**, including passes, in `generated-artifacts/cp-a-final-audit.json`. Reviewed snapshot SHA-256: `351e8911ad99ea4d3a267e017dd36c09e8d9e159d65b2ed68a88616b6fad28ae`.
- **0 structural issues** in applicable-array population, opposite-side empty arrays, proof null/range rules and taxonomy-ID/kind membership. Valid shapes do not prove factual accuracy.
- Supplemental findings, excluded from the requested three-field rate: compliance tags for composting (rows 35/63), seed-funding for a seed-library film (70), unsupported oral history (92), and current seed-stage inferred from seeking an investor introduction (49/93).

### 6. Partial Stage B thresholds and exact stop reason

- **53 / 72 ordered Dream lists processed**: 39 with saved scored candidates and 14 with empty candidate lists requiring no provider call. Nineteen lists remain uncompleted.
- **561 directed scores saved**. Another **15 current rows are prescore-only** from the failed next list and are excluded below.
- Read-only reconstruction from saved `llm_score` values, using existing reciprocal/headline rules and **no prescore fallback**: **234 person pairs; 7 at 50+, 5 at 60+, 4 at 75+; 0 reciprocal pairs**. The seven 50+ pairs involve **9 people**.
- These are **partial**, not certified final 72-list thresholds. Stale pair-table rows were not presented as fresh results, and the at-least-30-pairs acceptance is not established.
- The next list was Cameron Davis's Dream 3, entry `d20a9c3f-1af7-42ab-ac5d-11e54d09c5cd`. Its returned ninth output item's `reason` violated the existing **12-word maximum** (`scores[8].reason`). Validation rejected the response before scores from that batch were saved. The raw reason/candidate token was not retained and is not invented here.
- The invalid response nevertheless had real usage: **734 prompt tokens, 713 completion tokens, 0 cached; 0.160950 cents**, settled and included below.
- Per the stop-on-provider-failure instruction, no further paid request followed. No truncation, relaxed validator, automatic extra paid retry, scorer-prompt edit or weight change was made.

### 7. Exact spend, retained liability and next gate

| Measure | Cents |
|---|---:|
| Restored-credit resume actual spend | **16.321920** |
| Entire original pass actual spend | **41.463330** |
| All unresolved reservations, unchanged | **6.397770** |
| Conservative original-pass commitment | **47.861100** |
| Remaining under this pass's 60-cent cap | **12.138900** |
| Organization all-time actual | **69.775448** |
| Organization actual plus all open reservations | **76.173218** |
| Remaining under unchanged 300-cent organization cap | **223.826782** |

The restored-credit resume recorded **40 label responses and 40 score responses** with actual usage; one score response was invalid and 39 accepted. All three original unresolved reservation IDs and **6.397770 cents** remain intact. No uncertain request was marked rejected or settled with fabricated zero tokens.

The runner closed authorization in its finalizer. QA remains **paused**, with **0 running scoring jobs**. Digest dispatch remains off. No email, D migration, D/E advancement, new pass, deletion, model change, scorer-prompt/weight change, push or task-completion claim occurred.

Evidence:

- `generated-artifacts/cp-a-pass-1.json`: original identity, 143 relabels, 53 processed lists and failure.
- `generated-artifacts/cp-a-label-audit.json`: all 144 current records and source evidence.
- `generated-artifacts/cp-a-final-audit.json`: all reviewed dispositions, per-field errors, hard-gate/structural checks, partial scores and spend.
- `generated-artifacts/cp-a-semantic-errors.md`: **every remaining error individually listed**, with name, side, position, immutable entry ID and separate field explanations.
- `scripts/mvp-a-audit.ts`: reproducible **read-only** report, hash-guarded against reusing semantic judgments after labels change.
- `generated-artifacts/CP-A-audit-typecheck.txt`: scripts typecheck passed.

#### Exhaustive error index

Rows refer to the hash-pinned audit ordered by name, side and position; the expanded Markdown and JSON identify every row by immutable entry ID. Multiple rows in one cell have the same remaining error.

| Field | Entry rows | Remaining error |
|---|---|---|
| Provider role | 5, 108, 114, 124 | Recipient cleanup organizer leaks into the volunteer coordinator's provider identity. |
| Provider role | 12, 22, 41, 54, 143 | Managing a studio is not ownership. |
| Provider role | 12 | Recipient ceramics-instructor identity leaks into a studio manager's identity. |
| Self role | 15 | Unsupported community-gardener self-identity. |
| Provider role | 16, 28, 77 | Pricing projects does not establish recipient freelancer/designer identity as provider identity. |
| Helper role | 19, 38, 51 | Translator request does not establish unpaid volunteering status. |
| Provider role | 48, 65, 83, 94 | Community translation experience does not establish volunteering status. |
| Helper role | 27 | Coordinator responsibility replaced by volunteer. |
| Helper role | 134 | Student alone omits the stated coordinator responsibility. |
| Provider role | 40, 142 | Museum educator does not establish event-organizer identity. |
| Provider role | 59 | Pricing answers about a prototype proposal do not establish prototype-reviewer identity. |
| Provider role | 64 | Data consultancy does not establish the narrower data-scientist profession. |
| Provider role | 82 | Design consultancy does not establish freelance employment status. |
| Provider role | 89 | Audio-guide prototype review does not establish audio production. |
| Provider role | 106, 112 | Student-founder recipient identity leaks into the usability tester's identity. |
| Provider role | 126 | Pricing an accessibility proposal does not establish specialist/freelance-designer identities. |
| Audience | 5, 108, 114, 124 | Student volunteers are the resource, not the intended cleanup-organizer recipient. |
| Audience | 12 | Expected ceramics instructor, not beginner runner/student. |
| Audience | 35, 70, 131 | Expected documentary filmmaker, not gardeners/nonprofit founders inferred from film topics. |
| Audience | 54 | Beginner pottery does not imply beginner runners. |
| Audience | 94 | A volunteer handbook does not establish the coordinator recipient as a volunteer. |
| Audience | 96 | Volunteer-portal topic does not establish a volunteer-coordinator audience beyond the stated nonprofit founder. |
| Audience | 101, 138 | A SQL lesson does not establish beginner-analyst specialization beyond the stated student. |
| Audience | 112 | Advisor/educator replaces the stated student-founder recipient. |
| Audience | 120, 142 | Visitor demographics do not establish a bilingual-volunteer recipient beyond the stated education founder. |
| Audience | 132 | Scholarship-access founder does not establish scholarship-advisor identity. |
| Audience | 137 | Educator/student are unsupported additions to the language-learning-founder audience. |
| Modality | 3, 73 | Paid-pilot purchase is commitment, not money. |
| Modality | 4, 90, 107, 113 | Reading-club partnership is commitment, not access. |
| Modality | 19 | Translation is work, not conversation. |
| Modality | 38 | Translation is work, not intro. |
| Modality | 45, 62, 80, 91 | Teaching a SQL session is work, not conversation. |
| Modality | 63, 81, 92, 115 | Documentary partnership is commitment, not ongoing mentoring/meetings. |

**Next:** coordinator review of these failed examples and the reason-length rejection. Do not advance to D or silently start another paid pass. Further paid correction must be explicitly coordinated; the remaining 12.138900 cents is not a fresh allowance.

## Authorized extension rollout: November 17, 2026, 22:54 UTC

Supabase CLI dry-run and apply completed for only migrations 024, 025 and 026. Readback confirms all three in hosted migration history and the original closed pass at cap_cents=60. Defaults/other passes remain capped at 40 and the organization limit remains 300. No seed ran and D migrations 022/023 remain unapplied. Their later approved deployment must account for the now non-contiguous migration history (CLI --include-all after reviewing the exact pending list).

All three unresolved reservations, totaling 6.397770 cents, remain held: no attributable token response or explicit rejection establishes their outcome. No invented settlement or age-based release was made. Remaining conservative pass allowance is 28.460820 cents. No additional paid call ran during this rollout.

Verification: full backend 48/48 tests, selective-migration test, backend/API typechecks and builds, frontend production build, copy check, client-secret isolation, server boundary and diff checks passed. API development workflow restarted cleanly. Preview health reports both retry_revision and worker_retry_revision as openai-retry-v2-20261117 and organizer_digests_enabled=false. Landing page renders.

Published /api/healthz returns status=ok/provider=openai but has neither revision field. Thus the live worker is not yet verified as the new build. User Publish is required before A3 resumes, per the requested order. Saved pass progress remains 103 relabels and zero scored lists; CP-A audit and dependent CP-D/CP-E are not complete. CLI evidence: generated-artifacts/CP-A-migration-output.txt.

## Authorized extension prepared, not applied or published

The owner reports restored OpenAI credit (124) and a project limit (600). Those external billing values are owner-reported, not independently verified here. The latest instruction authorizes **60 cents for this existing A3 pass only**, with every other pass still capped at 40 cents and the organization still capped at 300 cents.

Prepared migration `20261117002600_authorized_a3_pass_extension.sql` permits at most 60 cents only for pass `38efb545-d95c-4159-b6ee-d58bbc577ada`, scope `6a46bae6-f99c-4ae2-a6c2-3fece8e824d9`, campaign `mvp-a-2026-11-17`, pass number 1. It updates that row's cap only. It does not reopen the pass, move its baseline, delete history, release reservations or change the 40-cent default. A mismatched existing target identity aborts the migration. Deterministic tests exercise the existing-row upgrade, immutable identity at the higher cap, rejection above 60, rejection above 40 elsewhere and the unchanged 300-cent organization ceiling.

**No hosted migration or paid call was performed for this preparation.** The coordinator owns Supabase CLI deployment of 024/025/026 and must request the owner's Publish action before further A3 calls. D migrations/implementation remain unverified and must not be bundled into the targeted migration deployment.

### Read-only unresolved-reservation audit

The hosted ledger shows exactly these unresolved reservations, all in the authorized QA scope:

| Reservation | Created at UTC, November 17 | Model | Reserved cents |
|---|---|---|---:|
| `9fc04341-99c4-40f1-8cf5-9bef476732e0` | 07:27:13.179894 | GPT-5 nano snapshot | 0.599820 |
| `8f287e99-0511-438c-bc3f-478477fc95f5` | 19:26:56.918932 | GPT-5 mini snapshot | 2.897375 |
| `fc7a8351-d46e-4c41-9ff7-92e808d76a79` | 19:30:04.672574 | GPT-5 mini snapshot | 2.900575 |
| **Total** | | | **6.397770** |

Every row has **zero linked actual-spend rows**, no resolution, and reservation-side token counters of zero. These zero counters are reservation placeholders, **not proof of zero provider usage**. Nearby settled calls belong to other reservation IDs and do not prove the outcome of these requests. The retained classifier/pass checkpoint JSON contains progress/failure metadata, not attributable provider token-usage responses. No archived per-request response/usage artifact establishing these three outcomes was found in the inspected artifacts.

**Safe recommendation: release 0 cents, settle 0 cents, retain the full 6.397770-cent liability.** Neither timeout/age nor the owner's authorization to reconcile supplies missing evidence. Only an attributable explicit provider rejection can justify `release_spend`; only attributable prompt/completion/cached token usage can justify `settle_spend`. Do not invent zero-token settlements, infer tokens from labels, match calls by time alone or mark uncertain requests rejected.

Organization actual spend remains **53.453528 cents**. Conservative original-pass commitment remains **31.539180 cents**, including every unresolved reservation. If the exact authorized extension is deployed, headroom becomes **28.460820 cents under 60**, not a fresh 60 cents. The organization retains **240.148702 cents** under its unchanged ceiling.

### Publish and worker verification

- D digest dispatch is now explicitly default-off via `DREAM_ORGANIZER_DIGESTS_ENABLED`. Only the literal `true` enables it. Leave it unset/false until CP-A passes and the D checkpoint is explicitly authorized. Transactional notification ordering and D implementation are otherwise unchanged.
- `/api/healthz` exposes nonsecret `retry_revision`, `worker_retry_revision` and `organizer_digests_enabled` fields. Expected revision: **`openai-retry-v2-20261117`**.
- A matching `retry_revision` proves the API bundle has the prepared policy. A matching, non-null `worker_retry_revision` additionally identifies the in-process worker running that policy; null must not be interpreted as a deployed/running external worker. `organizer_digests_enabled` must be **false** before resuming A3.
- A revision marker is not proof that migrations are applied. Independently verify 024/025/026 in Supabase CLI migration history, inspect the original pass's unchanged timestamp/state and new cap, verify QA paused/no overlapping paid runner, then resume the same checkpoint only after owner Publish.

Full A3 completion, 144-entry semantic audit and pair thresholds remain pending. No task is marked complete.

Prepublish checks for this preparation: **48 backend tests passed, 0 failed** (`generated-artifacts/CP-A-prepublish-full-tests.txt`); backend typecheck passed (`generated-artifacts/CP-A-prepublish-typecheck.txt`); API bundle build and API typecheck passed (`generated-artifacts/CP-A-prepublish-build.txt`). The pass-extension SQL test explicitly omits D migrations 022/023 and verifies that 024/025/026 install and enforce the caps without the digest table. Server boundary and client-bundle secret-isolation checks passed (`generated-artifacts/CP-A-prepublish-boundaries.txt`). Offline health-schema parsing preserved all three marker/gate fields. These are local build/offline test results, not a live-published health response.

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
