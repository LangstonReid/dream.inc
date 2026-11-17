# CP-B: attendee introduction consent

## Status

Implemented locally. Automated checks below pass. The **rendered-state component screenshot gap is closed with isolated browser fixtures**, using the real production Matches page and live adapters. CP-B is **not fully live-evidenced**: real authenticated browser/server observations remain outstanding. Fixture screenshots are not real sign-in, hosted authorization, or E2 evidence. No project task was marked complete and no downstream checkpoint (including E) is advanced by this report.

## Implementation

- Checked-in migration: `supabase/migrations/20261117002000_mvp_b_consent.sql`. Not applied to hosted Supabase.
- Organizer acceptance retains the selected Dream and Give version IDs and creates a pending match without consuming capacity. The existing `writeIntro` interface is wired through inline acceptance and the existing retry pipeline. A database lease prevents concurrent inline/worker claims of the same pending introduction. An unexpired claim preserves a delayed retry; persisted intro text prevents another claim. Provider-crash or lease-expiry recovery is retryable, not a guarantee of exactly-once external billing.
- C discovers notifications using durable match creation, non-null `intro_text`, and separate `unlocked_at` state. No notification, job, outbox, transport, email, or pipeline files were edited by B. Acceptance and consent HTTP requests no longer invoke immediate notification dispatch; the existing communications dispatch remains unchanged.
- `accept-intro` and `decline-intro` accept only `{id}`. The HTTP handler obtains the actor from verified authentication, not submitted identity. Existing `respond` uses the same guarded database function.
- Consent locks the scope and match, records only the caller's response, and atomically unlocks plus increments capacity once. Declines retain history, cannot be reversed by yes retries, remain visible as `You passed` to each decliner, and disappear for the other participant. A failed capacity guard rolls back that yes and unlock together.
- One server-only projection serves both live list and detail: first name, own frozen matched text and reason while pending; full names, email, explicitly shared profile links, and both frozen matched texts after mutual consent. Live detail URLs identify the durable match ID. Polling and post-response refresh update both views.
- Existing card/detail components bind conditional live actions, status, contact data and shared links using existing classes. No CSS or component redesign. Local preview behavior remains separate. Introduced actions use an encoded mailto subject of `{host name} introduced us on Dream`.
- Historical capacity counters are not rewritten. Pre-migration matches receive an accounting marker because the previous organizer acceptance function already consumed their capacity. New matches count only on unlock.
- Follow-up integration fixes are included: the OpenAPI action enum and regenerated schemas now contain both introduction responses, so the client no longer needs a local action-type extension. The same reserved 020 migration also replaces the alternate `communicate` inbox projection: pending, declined and blocked names are first-name-only; locked messages are withheld; declined threads disappear for the other party; decliners retain `declined: true` and `status: "You passed"`. Existing non-inbox commands are delegated unchanged to the original function moved into the owner-only private schema. Direct service-role access to that old projection is denied, so it cannot bypass the new boundary. No messaging features were added.

## Commands run and results

All database tests use isolated local PGlite with serial file execution and one database lifecycle per file. They do not connect to hosted Supabase.

1. `pnpm --filter @workspace/dream-backend exec tsx --test --test-concurrency=1 tests/mvp-consent.test.ts tests/lifecycle.test.ts tests/privacy.test.ts tests/communications.test.ts tests/accounts.test.ts`
   - **PASS: 6 tests**, zero failures.
   - Covers: no capacity at organizer acceptance; acceptance idempotency; both exact version IDs; unauthorized third-person yes and no; single yes remains private; actor-only acceptance; two submitted yeses unlock with one capacity increment; repeated yeses preserve unlock/accounting timestamps; decline after yes never unlocks; terminal decline retries; each caller can record a pass; hidden counterpart; contact/link visibility; frozen text after editing; competing pending matches cannot exceed capacity and failed unlock rolls back its response; authenticated clients cannot call the service-only projection; payload identity spoofing is rejected.
   - Intro lease assertions cover duplicate claims, durable delayed retry, expired-lease recovery, and no claim after intro text is persisted. No provider calls are made.
   - Alternate inbox assertions verify first-name-only pending data, no contact/link or locked-message leakage, full name after unlock, hidden counterpart decline, retained decliner `You passed`, no direct private-projection access, and authorized use of the public wrapper. Existing communications assertions were updated for the intentional declined-counterpart hiding behavior.
   - The authenticated handler regression uses isolated replacement Supabase transport with real local SQL RPCs. Both new actions reject third-person sessions, anonymous acceptance is rejected, actor spoofing and invalid IDs are rejected, the token chooses only its own side, and decline cannot be reversed by a yes retry. Existing lifecycle, privacy, profile/account and communications regressions also pass.
2. `pnpm exec tsx --tsconfig artifacts/dream/tsconfig.json --test artifacts/dream/src/lib/attendee/matching-consent.test.ts`
   - **PASS: 2 tests**, zero failures. Encoded recipient and exact subject; no mailto before unlock; live summary uses authorized own text and reason.
3. `pnpm --filter @workspace/dream-backend run typecheck`: **PASS**.
4. `pnpm --filter @workspace/dream run typecheck`: **PASS**.
5. `pnpm run check:copy`: **PASS**.
6. `pnpm run check:server-boundary`: **PASS**.
7. `git diff --check`: **PASS**.
8. `git check-ignore generated-artifacts/cp-b/backend-tests.txt`: evidence path is excluded from Git.
9. Non-interactive screenshot of the already-running `/matches` preview: **PASS for the anonymous sign-in gate only**. Saved as `generated-artifacts/cp-b/anonymous-matches-route.jpg`. The capture is unauthenticated and does not show or verify either changed card state.
10. `pnpm --filter @workspace/api-spec run codegen`: **PASS**, including generated library typechecks.
11. `pnpm exec tsx --test lib/api-spec/capture-consent.test.ts`: **PASS: 1 test**. Both generated Zod and client action schemas include `accept-intro` and `decline-intro`; unknown actions are rejected.
12. `node --check generated-artifacts/cp-b/rendered-states.mjs && node generated-artifacts/cp-b/rendered-states.mjs`: **PASS** for the scoped component-fixture journey against the existing running preview.
    - Uses the existing local Playwright/Chromium tooling in `.local/dream-capture-tools`; no testing helper, workflow restart, new app server, application edit, or public auth/demo change. The existing production `Matches.tsx`, `MatchRow`, `Detail`, `PortalShell`, `StoreProvider`, `useLiveAttendeeMatches`, `captureRequest` and `introMailto` execute unchanged.
    - Browser-local fictional session plus intercepted Supabase `/auth/v1/user` and `/api/capture` `load`/`matches` responses provide the fixture boundary. Pending responses intentionally contain only the counterpart's first name, own frozen text and reason, with empty counterpart text/contact/links, matching the server projection contract. This does **not** prove that the frontend independently redacts an overprivileged response, or that a real server authorizes that projection.
    - All non-preview traffic is aborted except the explicitly fulfilled mock auth response. Capture POSTs are fulfilled locally, never sent to the server; other API/auth/write requests are blocked. The request ledger records only mocked `load`, `matches`, and one `accept-intro` call. External Google Fonts requests were blocked, so screenshots use available fallback fonts.
    - Visible pending row/detail show `Jordan` (not `Jordan Rivera`), own text “Build an accessible neighborhood tool library.”, and exact `Yes, introduce us` / `Not now` actions. No counterpart text, email, profile URL, or mailto is present. The detail shows the supplied match reason.
    - Clicking the actual detail `Yes, introduce us` action exercised the real adapter's `{id}` payload and refresh against the mock. Row/detail then show disabled `Waiting for your yes` actions with contact and counterpart text still withheld. This is mock response feedback, not durable real consent.
    - Switching only the mock projection to introduced and reloading shows `Jordan Rivera`, `Introduced` in the row, `jordan+cpb@example.test`, the shared `https://example.test/jordan` link, and both frozen matched texts in detail. Row/detail have exact `Say hello` actions; `Not now` is absent.
    - The real generated row anchor was asserted exactly as `mailto:jordan%2Bcpb%40example.test?subject=Celia%20%26%20Rowan%20introduced%20us%20on%20Dream`; the decoded subject is `Celia & Rowan introduced us on Dream`. No mail client was launched.
    - Screenshots (1500×1050 desktop, visually inspected): `generated-artifacts/cp-b/pending-components.png`, `generated-artifacts/cp-b/waiting-components.png`, `generated-artifacts/cp-b/introduced-components.png`. Repro script: `generated-artifacts/cp-b/rendered-states.mjs`; assertion/request summary: `generated-artifacts/cp-b/rendered-states-results.json`. All are ignored generated evidence, not production assets.
    - Initial harness attempts exposed only a default-port origin normalization mismatch and a text locator matching both the real header and detail text; the harness was narrowed/corrected. No application changes were needed. A separate unmocked preview screenshot still renders the anonymous sign-in gate, not attendee states.

The first consent-test run failed because a test attempted two SQL statements in one prepared query. The harness assertion was corrected to use separate statements. All final automated runs above pass.

Non-sensitive raw command results are retained under ignored `generated-artifacts/cp-b/`, including `backend-tests.txt`, `frontend-tests.txt`, `api-codegen.txt`, `api-schema-tests.txt`, both typecheck results, `copy-check.txt`, and `server-boundary.txt`.

## Incomplete evidence

- **No real signed-in browser/server verification.** The real existing components now have isolated pending, single-yes waiting, and introduced screenshots, plus mock-backed action refresh and introduced reload assertions. These close only the component rendered-state gap. Real authentication, persisted action feedback/reloads, cross-session updates, real mutual-consent transitions, and mailto client launch remain unverified. No temporary public authentication bypass, workflow restart, app launch, or testing helper was used. E remains untouched.
- PGlite executes on one local connection. The two yes promises are submitted together, but this is **not** a real two-session PostgreSQL/MVCC race test. Transactional locking and rollback are exercised locally; hosted concurrent-session evidence remains for E.
- HTTP actor derivation and new action routing have authenticated handler tests with isolated replacement Supabase transport, plus static assertions and strict schema tests. This is not an observed hosted HTTP/browser end-to-end run.
- The previously reported shared OpenAPI and alternate inbox privacy gaps are **resolved locally** by the explicit follow-up assignment. The older immutable migration was not edited. C-owned backend `index.ts`, Express `app.ts`, and notification files were not edited by B.
- No live organizer acceptance, paid intro call, notification send, inbox observation, delivery claim, hosted migration, full production build, bundle-secret check, push, or E2 run occurred. C's delivery/discovery behavior is not certified by this checkpoint.

## Spend and next steps

- Workstream B paid spend: **0 cents**. No provider or email calls were made and no spend history was reset or deleted.
- Combined pre-existing A/C/task spend was not queried by B and is not asserted here. The coordinator's ledger remains authoritative.
- Next: integrate B/C migrations under coordinator control; collect the remaining real authenticated browser/server and concurrent-session evidence during the authorized verification pass. The component fixture screenshots do not replace that evidence. Preserve `AI_PROVIDER=openai`; no configuration was changed.
