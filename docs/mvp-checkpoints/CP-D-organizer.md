# CP-D organizer status and strictness (D1 and D2 only)

## Result

Implemented locally; offline acceptance tests and rendered component fixtures pass. No hosted mutation, paid call, actual email, workflow restart, app start, push or E verification was performed. Workstream spend: **0 cents**. The coordinator's cumulative ledger remains authoritative.

Read CP-B, CP-C and BC-integration before implementation. The older configuration/migration blockers in the per-workstream reports are superseded by BC-integration and the coordinator's confirmation that 020/021 are applied and the signed live webhook is enabled. None of that establishes E2 delivery.

## Implementation boundary

- Added `supabase/migrations/20261117002200_mvp_d_organizer_status.sql`. This migration has **not** been applied to hosted Supabase. Never edited applied migrations 020/021. Migration 023 and D3 belong to the digest agent.
- The new service-only `organizer_match_cards` read projection independently checks active organizer/host membership and projects persistent `pair_scores` and `matches` in one database statement.
- Exact labels: **Suggested**, **Intro sent**, **One said yes**, **Introduced**, **Passed**. A persisted decline takes precedence over a yes; unlocked state is Introduced; organizer skips are Passed. Accepted rows remain visible after polling and strictness changes instead of disappearing from the old new/seen-only query.
- `Intro sent` is the required organizer-accepted/pending-consent lifecycle label, not a claim that an email was delivered. This projection does not inspect or change `message_log`; actual provider/inbox delivery remains E evidence.
- Saved event strictness is authoritative over the submitted band. Only 50, 60 and 75 are accepted. Legacy non-event scopes can use the submitted valid band; a missing event setting uses that existing request value. An invalid saved setting raises an explicit error rather than silently changing bands.
- Eligible new/seen suggestions are ranked by headline score with deterministic person-ID tie breaks. Include all suggestions at or above band, then the highest remaining suggestions only until there are three. Decided cards do not consume this suggestion floor. With fewer than three eligible suggestions, return only those available. Stale/withdrawn rows are not fillers.
- Below-band fillers bind the existing exact `below your strictness, added to reach 3` label. Historical decided cards are retained independently of band and are not marked as fillers.
- The existing live organizer adapter maps persisted labels to the existing pending/accepted/skipped card branches, preserving score, identities, reason, timestamp and fill flag. Live identity names take precedence over unrelated preview-store names.
- Existing status-pill classes, card layout, routes and styles are retained. Added only the requested Suggested pill and replaced the existing decided-pill text in live mode. Demo labels remain unchanged. Existing live Archive/Restore controls are disabled: there is no persistent operation for those actions, and the previous adapter incorrectly translated both to skip. No new action, copy or control was introduced.
- No scorer, AI, transport, worker, digest, email template or notification file was edited. No shared email boundary conflict was encountered.

## Checks run

1. `pnpm --filter @workspace/dream-backend exec tsx --test --test-concurrency=1 tests/mvp-organizer.test.ts tests/mvp-consent.test.ts tests/lifecycle.test.ts tests/privacy.test.ts`
   - **PASS: 4 tests, 0 failures**, each SQL suite using its own offline PGlite lifecycle. All checked-in migrations installed locally.
   - D assertions cover all five persistent labels; actual organizer accept, first consent, mutual consent and decline transitions; decline precedence; organizer skip; strictness 50/60/75 inclusive boundaries; saved-band precedence; deterministic floor; decided-card retention; fewer than three eligible rows; stale/withdrawn exclusion; invalid band; attendee denial; cross-scope denial; left organizer denial; service-role gate and direct authenticated execution denial.
2. `pnpm exec tsx --tsconfig artifacts/dream/tsconfig.json --test artifacts/dream/src/lib/live/organizer-matches.test.ts`
   - **PASS: 1 test, 0 failures**. All exact labels, lifecycle-to-existing-card mapping, fill flag and stable durable pair identity.
   - An initial test import reached Vite-only environment configuration in the hook. The pure organizer adapter was extracted so the final offline test does not import browser configuration. No runtime configuration was changed.
3. `pnpm --filter @workspace/dream run typecheck`: **PASS**.
4. `pnpm --filter @workspace/dream-backend run typecheck`: **PASS**.
5. `pnpm run check:copy`: **PASS**.
6. `pnpm run check:server-boundary`: **PASS**.
7. `git diff --check`: **PASS**.
8. `node --check generated-artifacts/cp-d/rendered-states.mjs && node generated-artifacts/cp-d/rendered-states.mjs`: **PASS**.
   - Uses existing local Playwright/Chromium against the already-running preview, not an expensive testing helper or a new app server.
   - Real `EventDetail`, organizer card components and live matching adapter, with fictional browser-local auth and intercepted capture responses. Only mocked `load` and `matches` were requested. No production auth bypass or application fixture route was added.
   - All API/auth traffic was intercepted or blocked; all non-preview traffic was blocked except the locally fulfilled auth-user response. No real write, email, provider or paid operation ran.
   - `organizer-active.png` visibly shows Suggested, Intro sent, One said yes, Introduced and the exact existing below-band label. `organizer-passed.png` shows Passed in the existing Archived tab. Disabled Archive/Restore controls were asserted. Both images were visually inspected.
   - Repro script, assertion/request report and images are under ignored `generated-artifacts/cp-d/`.
9. Non-interactive Screenshot tool on the same organizer URL without the fixture: existing sign-in gate renders correctly. Saved `generated-artifacts/cp-d/anonymous-organizer-route.jpg`. This is not signed-in status evidence.

## Gaps and handoff

- Migration 022 still requires coordinator review/application through the normal Supabase migration process. The new API projection depends on that migration.
- Component screenshots are fixtures, not hosted authentication, real persisted browser transitions, real cross-session concurrency or E2 evidence. Real signed-in organizer UI was **not verified**. SQL persistence/authorization and component presentation were checked separately.
- Full regression, production build, bundle-secret check and live E verification were not run by this scoped workstream. Do not infer they passed.
- D3 digest dry-run output belongs to the digest agent's checkpoint. This report does not declare the whole CP-D complete without that report and coordinated acceptance.
- E live delivery/full-loop verification remains later. No delivery rows or inbox receipts are asserted here.
