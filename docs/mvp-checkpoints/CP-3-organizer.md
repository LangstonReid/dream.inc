# CP-3 organizer verification: Phase 3.1 and 3.2

## Result

**D1/D2 ready for coordinated migration, with explicit live-authentication prerequisites below.** Local migration 022, organizer projection, adapter and rendered fixtures pass. Founder dinner counts were independently verified with SELECT-only hosted reads. This is not a claim of signed-in hosted organizer verification or completed CP-4.

Authority: `attached_assets/DREAM_MVP_FINISH_1794976095204.md` and `docs/mvp-checkpoints/finish-authority.md`. CP-2 is passed under the amended Give-only 50+ gate. Phase 3/4 may proceed without another approval; inbox confirmation still requires the owner.

No application files or migrations were changed in this verification pass. Matching files and concurrent corrective tests remain owned by `mvp-openai-recovery` and were not edited. No hosted writes, seeding, relabeling, embeddings, scoring, email, paid/provider calls, workflow operations or publishing occurred. Incremental spend: **0 cents**.

## Founder dinner counts from current hosted state

Read-only snapshot:

- Scope: `23340cda-344b-46b5-a6c4-f07a28b33dac`.
- Event: `founder-dinner-qa-event`, Founder dinner QA.
- 24 completed active memberships, 209 saved pair rows, 0 matches.
- Matching remains paused.
- The organizer projection from 022 is **not installed**. Migration history SELECT found 030 applied but not 022, 023 or 031 among those queried.

| Band | Eligible Suggested at/above band | Below-band floor additions | Suggested cards | Decided cards |
|---|---:|---:|---:|---:|
| 50 | 162 | 0 | 162 | 0 |
| 60 | 158 | 0 | 158 | 0 |
| 75 | 138 | 0 | 138 | 0 |

These are current persisted `pair_scores` counts, independently matching the coordinator's corrected CP-2 Give-only figures. The SELECT reproduces 022 eligibility/ranking/floor logic; it does **not** invoke a hosted function that does not yet exist. Each band already exceeds three, so no Founder floor additions should appear. The offline SQL test separately proves actual filler behavior and the exact label when fewer than three at-band suggestions exist.

Evidence and reproducible SELECT-only script:

- `generated-artifacts/cp3-organizer/read-only-evidence.ts`
- `generated-artifacts/cp3-organizer/hosted-evidence.json`

No matching runner or provider was imported by this script. It uses the existing `hostedQuery` helper's default read-only mode.

## Current local implementation review

- `20261117002200_mvp_d_organizer_status.sql` requires the existing pair/match tables and consent columns from 020. Its service-only read projection also checks active organizer/host membership.
- Exact persistent labels: Suggested, Intro sent, One said yes, Introduced, Passed. Declines override a pending yes; unlock is Introduced; persisted organizer skip is Passed. Intro sent is the prescribed lifecycle label, not email-delivery evidence.
- Saved valid event strictness overrides the caller's band; valid bands are 50/60/75. The ranking includes every eligible pair at band, then only enough highest remaining suggestions to reach three. Decided cards are retained independently of band and do not consume the suggestion floor.
- Existing organizer live adapter/card binding preserves the five labels, IDs, score, reason and floor flag. No visual redesign, route or style changes were needed.
- 023 is separate and belongs to the digest workstream. Its message-log additions require 021, while 022 requires 020. Coordinator should review/apply the missing migrations in order through the normal migration process before publishing code that queries `organizer_match_cards`. Do not try to publish the organizer adapter first or infer that a later applied migration implies 022/023 were applied.

## Checks run now

1. `pnpm --filter @workspace/dream-backend exec tsx --test --test-concurrency=1 tests/mvp-organizer.test.ts`
   - **PASS: 1 test**, isolated local PGlite, all current checked-in migrations including 022/023.
   - Exercises all five persisted status transitions, saved-band precedence, inclusive 50/60/75 thresholds, floor behavior, fewer than three available pairs, stale/withdrawn exclusion, declined/decided retention and authorization gates.
2. `pnpm exec tsx --tsconfig artifacts/dream/tsconfig.json --test artifacts/dream/src/lib/live/organizer-matches.test.ts`
   - **PASS: 1 test**. Exact label mapping, existing card branches, stable IDs and floor flag.
3. `pnpm --filter @workspace/dream run typecheck`: **PASS**.
4. `git diff --check`: **PASS**.
5. `pnpm exec tsx generated-artifacts/cp3-organizer/read-only-evidence.ts`: **PASS** after correcting the evidence script's initial CommonJS/top-level-await harness issue. No query ran in that initial failed harness invocation.
6. `node --check generated-artifacts/cp3-organizer/render-founder.mjs && node generated-artifacts/cp3-organizer/render-founder.mjs`: **PASS**.
   - Real existing organizer component and live matching adapter receive locally intercepted auth and capture responses using the actual read-only Founder names, scores, statuses and reasons.
   - At each band, asserted the complete rendered row count and Suggested-pill count: 162/158/138. Asserted no below-band floor label, as expected for this data.
   - All API/auth requests were intercepted or blocked; only local preview document/static module requests were forwarded. Only mocked `load` and `matches` actions occurred. No decision action or hosted mutation was forwarded.
   - Screenshots: `generated-artifacts/cp3-organizer/founder-band-50.png`, `founder-band-60.png`, `founder-band-75.png`. Band-75 screenshot visually inspected; all three have automated row/count assertions.
   - Request ledger: `generated-artifacts/cp3-organizer/render-founder-results.json`.
7. `node generated-artifacts/cp-d/rendered-states.mjs`: **PASS** on the current running preview.
   - Re-confirms all five exact labels and the floor label with explicitly synthetic state fixtures. Existing images: `generated-artifacts/cp-d/organizer-active.png`, `organizer-passed.png`.
   - Founder currently has no persisted matches, so its real data can only truthfully show Suggested. The other four labels are fixture evidence, not invented Founder transitions.
8. Screenshot tool on the unmodified Founder organizer route: existing anonymous sign-in gate renders. `generated-artifacts/cp3-organizer/anonymous-founder.jpg`.

All generated evidence paths above are ignored local artifacts, not public application fixture routes.

## Live gaps and coordinator handoff

1. **Apply 022 and 023 under coordinator control.** No migration was applied by this workstream. Re-run the authenticated organizer endpoint after application, using an authorized real session.
2. **Founder owner identity is not linked to an authenticated user.** The hosted event owner's `auth_user_id` is null. A signed-in owner must be linked/provisioned through the approved setup path before real organizer access can be demonstrated. No auth bypass or guessed credentials were used.
3. **Founder event presentation is incomplete for a live organizer page.** Saved presentation contains only `id`, `name`, `token`, `active`, with no `strictness`. The current hook sends `ev.strictness`; without a valid saved band, the live HTTP request fails required-band validation. The browser fixture explicitly supplied bands 50/60/75 and display-only event fields; it did not repair hosted data. Coordinator should persist valid event configuration via the authorized event setup path before CP-4. No silent production fallback was added.
4. Fixture screenshots therefore do **not** verify real authentication, the hosted organizer RPC, or saved strictness updates. The existing signed-out screenshot confirms only the gate. Real signed-in UI remains unverified.
5. The existing page-level Matches tab badge reads from the preview-store selector and shows 0 in the fixture, while the real live tab's Active chip and rendered cards correctly show 162/158/138. This pre-existing page-level count integration is noted, not silently relabeled as real evidence or changed outside this verification scope.
6. Digest scheduling/configuration and dry-run output belong to the digest agent's CP-3 contribution. This report does not certify D3 or whole CP-3. Coordinator combines the Phase 3 report with CP-4 as directed.
7. Owner inbox participation, live mutual consent, delivery webhook rows, capacity-once assertions, full regression/build, bundle-secret check and GitHub push remain CP-4 responsibilities. No CP-4 step is claimed here.

## Owner-authorized Founder account linkage follow-up

This subsection supersedes gaps 1 through 3 above where noted. The owner authorized linking only the Founder QA event to the specified existing organizer account.

### Maintenance process and proof

- Read the database and environment-secret skills. This project uses external Supabase, so the documented Supabase CLI maintenance path, not Replit managed-database production SQL, applies.
- Added `scripts/founder-organizer-maintenance.ts`, a checked-in bounded DML maintenance command. Account email is supplied via `FOUNDER_OWNER_EMAIL`; no personal address, password, session or token is committed in a migration or script.
- Default mode is SELECT-only. Initial inspection proved **one existing auth account, one confirmed account, and one already-linked relational person**. No auth user or person was created and no auth/session API was called.
- Explicit `--apply --confirm-founder-only` executed one atomic Supabase CLI DML block. It requires the exact paused `founder-dinner-v1` event scope, event legacy ID, organization association, and expected unlinked synthetic previous owner. It refuses an unexpected existing real owner.
- Changed only the Founder QA event owner to that existing person, set its presentation strictness to **60**, completed missing display metadata, and upserted an active **organizer membership in this one event scope**. The added organizer is not marked onboarded, so completed attendee count stays 24.
- Preserved every organization and every other-scope membership, checked transactionally with row-content comparisons. Founder entry rows and pair rows were also compared transactionally and remained identical. No organization ownership was transferred, including the QA organization; no real organization membership or admin role was changed.
- Post-write SELECT proof: `owner_is_target=true`, `organizer_membership=true`, `capture_event_visible=true`, `presentation_ready=true`, `strictness=60`, `paused=true`; **144 entries, 209 pair rows, 24 completed memberships**, unchanged.
- Digest timezone remains **null**, deliberately. Setting UTC is not needed for the Matches tab and could make a newly real organizer inbox eligible for scheduled email. No digest schedule or send was enabled by this maintenance.
- During follow-up inspection the 022 organizer projection was present, installed under coordinator control, not by this script. A SELECT against the actual hosted `organizer_match_cards` service projection for the linked owner returned **158 Suggested, zero floor additions** at saved band 60. This is actual hosted read-projection evidence, not a browser authentication claim.
- The first attempted apply was rejected by the CLI because it does not accept multiple prepared statements. No SQL executed in that rejected call. The final single atomic DML block succeeded.
- Standalone TypeScript check of the maintenance command and `git diff --check` both passed.

Invocation, with the owner-approved existing account supplied securely in the environment:

```sh
pnpm exec tsx scripts/founder-organizer-maintenance.ts
pnpm exec tsx scripts/founder-organizer-maintenance.ts --apply --confirm-founder-only
```

### Remaining browser and live prerequisites

- The owner must sign in normally to that existing account on the deployed app and open `/org/events/founder-dinner-qa-event?tab=matches`. No password was requested, no bearer/session token was copied, and no authentication bypass was added.
- The anonymous capture browser still correctly shows the sign-in gate. Follow-up screenshot: `generated-artifacts/cp3-organizer/linked-founder-anonymous.jpg`. Real signed-in browser verification still requires the owner's normal session or approved interactive handoff.
- The live worker remains on the older revision according to the coordinator. This maintenance did not publish, unpause matching, enable paid stages or assert the corrected revision is live.
- No email, provider call, scoring, seed operation, inbox confirmation or CP-4 consent step ran. Incremental spend remains **0 cents**.
