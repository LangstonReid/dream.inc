# Dream

Dream connects people inside events and communities through what they want (their Dream) and what they can offer (their Give).

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Live capture env: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`; setup/verification additionally uses `SUPABASE_DATABASE_URL`. See `docs/live-capture-setup.md`.
- `DATABASE_URL` belongs to the original Express/Drizzle scaffold, which live capture does not use.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Live backend: Supabase Auth, PostgreSQL row-level security, hosted Data API, and validated database functions
- Original API scaffold: Express 5 + Drizzle ORM (not required for the current capture release)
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

The user has superseded the initial frontend-only scope: use Vercel hosting and Supabase for real sign-in and data capture. Matching and OpenAI are explicitly not in scope. Live mode must not expose demo role overrides or sample members.

The revised attendee specification is `attached_assets/Pasted-Rebuild-the-attendee-onboarding-flow-for-Dream-from-scr_1794702838043.txt`. Attendee onboarding uses organizer branding. Private résumé/background processing stays local; persist approved profile data only. See `docs/live-capture-setup.md` for the external database migration and Vercel setup workflow.

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
