# Dream

Dream connects people inside events and communities through what they want (their Dream) and what they can offer (their Give).

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm db:plan` / `pnpm db:push` — Supabase CLI migrations only; never push the unused Drizzle schema into Supabase
- Server configuration, worker, migration baseline, tests and limits: see `README.md` and `docs/architecture.md`.
- `DATABASE_URL` belongs to the original Express/Drizzle scaffold, which live capture does not use.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Live backend: Supabase Auth, PostgreSQL row-level security, hosted Data API, and validated database functions
- API: Express 5 capture transport; shared matching data package in `src/server`. The original Drizzle schema remains unused.
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

_Populate as you build — short repo map plus pointers to the source-of-truth file for DB schema, API contracts, theme files, etc._

## Architecture decisions

_Populate as you build — non-obvious choices a reader couldn't infer from the code (3-5 bullets)._

## Product

Organizers pay for the platform. Attendees use it to find relevant people and exchange opportunities. The first build is a frontend demonstration with realistic sample data, not a live networking service.

The detailed frontend requirements, page list, design tokens, and copy constraints are in `attached_assets/dream-replit-frontend-prompt_1794699700931.md`.

## User preferences

The user has expanded capture-only scope to backend matching infrastructure with deterministic stubs. The UI is final: do not change pages, components, copy, routes, layout or styling. Put compatibility transformations in the data layer. Keep paid calls disabled by default. Live mode must not expose demo role overrides or sample members.

Attendee onboarding uses organizer branding. Private résumé/background processing stays local; persist approved profile data only. `docs/architecture.md` preserves the matching specification and explicit compatibility decisions. New hosted migrations are gated on the server credential and CLI cutover; `DREAM_RELATIONAL_BACKEND=1` must not be set before that cutover.

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
