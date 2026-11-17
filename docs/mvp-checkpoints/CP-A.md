# CP-A: blocked at paid provider access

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
