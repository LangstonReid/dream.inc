# Dream

Community profiles and a matching infrastructure prepared for Supabase and
Vercel. The existing React screens are unchanged by the infrastructure pass.

## Install and develop

```sh
pnpm install --frozen-lockfile
pnpm --filter @workspace/dream-backend run build
```

Use the existing web and API workflows in Replit. The capture API is
`POST /api/capture`; the same handler is a Vercel Node function.

## Environment

| Variable | Where | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | server and public build | Supabase project URL |
| `SUPABASE_ANON_KEY` | public client/server | Public anon key; existing `SUPABASE_PUBLISHABLE_KEY` is accepted as an alias |
| `SUPABASE_SERVICE_ROLE_KEY` | server/worker only | Relational data access; never exposed through Vite |
| `SUPABASE_DATABASE_URL` | operator CLI only | Existing project connection for migrations; never a browser variable |
| `OPENAI_API_KEY` | server/worker only, optional | Direct provider credential; no managed proxy is used |
| `AI_PROVIDER` | server/worker | `stub` by default; `openai` explicitly opts into paid calls and requires a key at startup |
| `DREAM_RELATIONAL_BACKEND` | server | `1` only after migrations and service-role configuration; otherwise legacy capture transport |

Keep all credentials out of Git. An OpenAI key alone does not opt into spending.
The explicit provider setting resolves the specification's conflicting
automatic-switch and default-stub instructions in favor of cost safety.

## Migrations

Every change is a committed Supabase CLI migration. Do not edit `001_capture.sql`,
which was already applied before CLI migration history existed.

On the **existing Dream Supabase project only**, first register that baseline:

```sh
pnpm db:baseline
pnpm db:plan
pnpm db:push
```

These commands wrap `supabase migration repair` and `supabase db push
--include-seed`, redacting connection URLs from output. For a new empty project,
skip `db:baseline`. Never mark an unapplied migration as applied.

The new migrations retain the old tables in `capture_archive`, backfill
relational records, then replace public capture names with filtered views.
Do not enable the relational flag before they finish. Restart the API and worker
after changing server configuration. A database backup and staging rehearsal
are recommended before cutover; database rollback is not accomplished by
reverting application code alone.

## Worker and tests

```sh
pnpm worker
pnpm test:matching
pnpm test:synthetic
pnpm --filter @workspace/dream-backend run test:performance
pnpm check:server-boundary
pnpm check:copy
pnpm --filter @workspace/dream-backend run typecheck
```

The worker requires the service-role key even in stub mode. The existing Node
API process starts it when the relational flag is enabled; `pnpm worker` also
starts it independently. Use one of these on a persistent service, not both.
It is not a Vercel request background task. The Vercel web function does not
keep a worker running after a request.

Tests use isolated PostgreSQL/WASM with pgvector, not the real project. They
never import existing members or modify hosted data. Benchmark output labels
its environment; it is not a hosted latency guarantee. The strict copy check
currently reports pre-existing attendee copy that conflicts with the new ban;
this pass deliberately does not alter those finalized UI files.

### Account persistence and permission checks

Supabase remains the account provider by explicit user choice. Do not migrate
existing members to Clerk or activate the unused `lib/db` Drizzle database.
The Express API validates the generated OpenAPI request envelope, then the
shared server data layer validates action payloads and enforces scope ownership.
The public fictional tour remains isolated under `/demo`.

Run `pnpm test:accounts` for isolated API session and live-selector regressions.
The tests cover confirmed identity checks, independently reloaded profiles,
cross-session event updates, denied event takeovers, denied browser admin
access, and exclusion of fictional identities from live selectors. The broader
`pnpm test:matching` suite also checks mutual consent and persisted messaging.

For an explicit hosted **development-only** check:

```sh
pnpm --filter @workspace/dream-backend exec tsx tests/hosted-accounts.ts
```

This creates two disposable confirmed fictional accounts, signs them in
independently, saves exactly three approved Dreams and Gives per account,
and checks the running `/api/capture` service with separate access tokens.
It verifies that an organizer sees both members, an attendee sees only their
own captured profile, and an organizer's event update appears in the other
session. It then deactivates the test event and deletes only its disposable
authentication identities. Immutable fictional application history remains.
It does not send signup emails, test email delivery, or enable paid calls.
A credential-free result is written under
`generated-artifacts/account-sessions/results.json`.

Live administrator screens, billing, and public reports remain unavailable.
Administrator diagnostics require a server-only service credential; neither a
browser role override nor user-editable metadata grants that access.

For operational metrics, POST `{"action":"admin"}` to `/api/capture` using
the service-role credential as the bearer token, from a secure server only.
Do not put this credential into an organizer browser or a URL.

## GitHub

Target: `LangstonReid/dream.inc`. Work is on local branch `next`. Push that
branch and open a PR to `main`; do not merge automatically. GitHub integration
access must be available before this can be done from this workspace.

See [architecture](docs/architecture.md) for decisions and limitations.
