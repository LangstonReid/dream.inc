# CP-3 digest: read-only schedule ready

Governing scope: Phase 3.3 of `DREAM_MVP_FINISH_1794976095204.md`. No real organizer digest may be sent during this task.

## Result and safety

- The worker now enables the **read-only** digest schedule after scoring and transactional notifications, polling at most every 30 seconds. The legacy delivery gate remains irrelevant to this safe schedule.
- `digestSchedulePolicy()` reports `enabled: true`, `mode: dry-run`, `externalDeliveryEnabled: false`. Worker health's existing `organizer_digests_enabled: false` continues to mean **external delivery is off**, not that the dry-run schedule is off.
- The scheduled path calls only preview/configuration-read functions. It never discovers or claims outbox rows, reserves pairs, updates a watermark, writes `message_log`, or invokes a transport. Its logs contain counts, not names, addresses or email bodies.
- No environment flag enables real digest delivery. The digest module imports the mail transport type only, not the Resend implementation. The queue/retry exercise requires explicit `offlineOnly: true` dependencies and has no production caller/default transport.
- The current workspace source is ready; no workflow was restarted or published here. There is no claim that this new schedule is already running in the deployed worker.
- Existing `data/communications.ts` already uses the shared validated sender resolver for `emailConfigured`, supporting preferred `NOTIFICATION_FROM` and legacy fallback. No duplicate sender configuration is required.

## Offline dry-run output

This is an isolated **offline scheduling fixture**, not a read of the hosted Founder dinner, not the real 162-pair result, and not proof of inbox delivery. Two organizer memberships each receive one identical preview at the local scheduled boundary:

```text
mode: dry-run
externalDeliveryEnabled: false
event: Founder dinner (offline fixture)
timezone: America/New_York
local date: 2026-03-08
due: 2026-03-08T13:00:00Z = 09:00 event-local
saved band: 60
qualifying new pairs: 2
subject: 2 new matches in Founder dinner (offline fixture)

Avery Test + Jordan Test (75)
Casey Test + Taylor Test (60)

View Matches: https://dream.example.invalid/org/events/offline-founder-dinner?tab=matches
```

The fixture has 3 qualifying pairs at band 50, 2 at 60, and 1 at 75. Digest selection has **no three-pair floor**. No qualifying pairs means no mail, no daily outbox row, and no watermark advance. The full structured output is retained in the ignored test evidence.

## Tests and evidence

Commands:

- `pnpm --filter @workspace/dream-backend run typecheck`
- `pnpm --filter @workspace/dream-backend exec tsx --test --test-concurrency=1 tests/mvp-digest.test.ts tests/mvp-notifications.test.ts tests/worker.test.ts tests/communications.test.ts tests/schema.test.ts tests/a3-extension.test.ts`

Result: **17 passed, 0 failed**, backend typecheck passed. Evidence: `generated-artifacts/CP3-digest-tests.txt`, `generated-artifacts/CP3-digest-dryrun.json`, and `generated-artifacts/CP3-digest-typecheck.txt` (ignored).

Coverage: spring/fall DST, fractional-hour timezone, pre-9am exclusion and late-tick catch-up; saved bands; invalid/missing timezone or band surfaced explicitly; one snapshot per event/organizer/local date; zero-count exclusion; new pairs since the successful watermark; rescored old pairs excluded; immutable retry payload/key; lease fencing; backoff and maximum three attempts; 23-hour ambiguous-outcome cutoff; webhook-before-response and delivered/bounced logging; revoked organizer cancellation; dry-run write absence; enabled/throttled dry-run-only schedule; subsequent scoring despite notification/digest failures. SQL tests are serial, one PGlite lifecycle per file. All transport exercises use offline mocks.

## Coordinator activation order and decisions

1. Review `20261117002200_mvp_d_organizer_status.sql`, then `20261117002300_mvp_d_digest.sql`. The coordinator owns hosted application; neither was applied here. 023 depends on 021's message log/webhook, not on unpublished changes to matching. Since later migrations already exist, use the normal reviewed Supabase CLI history/plan procedure for these older outstanding files; do not repair/skip history or run the broad seed-inclusive push blindly.
2. Apply the reviewed pending migrations in that order **before** activating this worker source. Leave real digest delivery disabled; this implementation requires a separate future code/owner authorization to introduce a real sending path.
3. Confirm each event's actual IANA timezone before configuring `events.digest_timezone` through an approved migration/operator process. No server/attendee/location-derived timezone is guessed. Missing zones are explicit configuration issues. Hosted Founder dinner's timezone was not inspected or changed here. A missing/invalid saved strictness is likewise reported rather than silently defaulted.
4. When authorized, the service-only `preview_organizer_digests(p_at)` and TypeScript `dryRunOrganizerDigests(at)` provide a read-only hosted preview. The helper omits recipient addresses from its returned report. No hosted read/mutation was needed for this checkpoint.

Policy is explicit: evaluate at 9am local; a late worker catches up that local day, using the 9am cutoff so pairs arriving afterward wait until tomorrow. Successful provider acceptance advances the delivery watermark, **not** an assertion of delivery. Exhausted ambiguous sends keep pair reservations rather than silently retry under a new daily key; future real activation must retain an operator-review path.

Because previews deliberately do not simulate a successful send or advance persistent state, the same eligible pairs may reappear on the next day's preview until a real digest is separately authorized. Same-day runtime preview logging dedupes in memory; restart can log that harmless preview again. The durable daily uniqueness, pair reservations and watermarks were exercised only inside the isolated offline database.

No paid calls, hosted mutations, publish, seed, real sends or external subscription changes ran. **Incremental spend: 0 cents**; cumulative project spend remains the coordinator's ledger. Organizer screenshots/band verification belong to the other Phase 3 agent. Phase 4 inbox receipt still requires the owner's confirmation; it is not inferred here.
