# Dream

Dream connects people inside events and communities through what they want (their Dream) and what they can offer (their Give).

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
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

The initial build must remain frontend-only: no backend or authentication calls. Include attendee, organizer, and super admin views with a persistent development role switcher.

The revised attendee specification is `attached_assets/Pasted-Rebuild-the-attendee-onboarding-flow-for-Dream-from-scr_1794702838043.txt`. The user's explicit latest instruction overrides its backend sections: "Don't build or connect any backend, just build front end." Attendee screens must use organizer branding only and hide the developer role switcher; it remains available outside attendee routes. Do not activate provisioned services for this work.

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
