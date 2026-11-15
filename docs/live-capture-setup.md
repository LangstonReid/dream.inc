# Dream live capture

## What is live

- Supabase Auth handles email/password accounts, email confirmation, password resets, and sessions.
- Supabase PostgreSQL stores organizer-owned events, approved attendee event profiles, and account/branding preferences.
- Public invite lookups reveal only event configuration. Other reads and writes require authentication and row-level authorization.
- Matching, introduction messages, billing, administrative demos, and remote AI are disabled in live mode.
- Raw résumé files, pasted experience text, and private onboarding answers remain browser-local. Only approved dreams, gives, North Star, and profile links are submitted; the database function also strips private fields.
- No sample people or events are imported. Browser-local demo accounts are not live accounts.
- Image uploads are not enabled in this capture release. Uploaded file bytes are never embedded in the database.

The hosted Supabase Data API and database functions are the backend; Dream does not depend on the scaffold Express API for this release.

## Configuration

Keep these in the project's secure environment settings:

- `SUPABASE_URL`: the public project URL.
- `SUPABASE_PUBLISHABLE_KEY`: the public client key, never an administrator/service-role key.
- `SUPABASE_DATABASE_URL`: the administrative session-pooler connection string, used only for explicit schema setup and verification. Never copy it into Vercel's frontend environment or a `VITE_` variable.

Vite exposes only the first two public settings to the browser. Vercel builds fail if they are missing rather than silently publishing the demo.

## Database changes

This is an external Supabase database. Replit publishing does not manage its schema.

Run `node scripts/supabase-migrate.mjs` once for an empty project. It checks that the database target agrees with the configured project and verifies TLS with Supabase's official CA. It refuses to overwrite an installed capture schema. Subsequent changes belong in new reviewed SQL migrations under `supabase/migrations/`; never run schema changes automatically on app startup or Vercel builds.

Run `node scripts/supabase-verify.mjs` to verify real password auth, persistence, private-data stripping, server validation, and authorization through Supabase HTTP APIs. It creates isolated temporary auth fixtures without sending emails and removes them afterward.

## Before production signup

In **Supabase → Authentication → URL Configuration**:

1. Set Site URL to the actual Vercel production URL after publishing.
2. Add the actual site’s `/signin` redirect and the development preview’s `/signin` redirect to Additional Redirect URLs. Include query-string variants, or use Supabase’s documented wildcard pattern for that exact host.
3. Keep email confirmation enabled. An attendee’s draft stays on their device until they confirm, sign in, and finish saving.
4. Configure production SMTP under Supabase Authentication email settings. Supabase's built-in test sender is restricted and is not a general production email-delivery service. Do not disable confirmation merely to get past delivery setup.
5. Test confirmation, password recovery, and email-change delivery with an inbox you control.

These settings require the Supabase account owner; database credentials do not grant access to the Supabase Management API.

## Vercel hosting

`vercel.json` configures a root-of-monorepo Vite build, SPA route fallback, and basic security headers.

`node scripts/vercel-configure.mjs` uses the connected Vercel account to create/configure the `dream-community-platform` project and set only its public Supabase configuration. It does **not** publish or upload source.

To publish from this workspace, use Vercel’s CLI from the repository root, authenticate to your own account, select the configured project, and approve the deployment:

```sh
pnpm dlx vercel link
pnpm dlx vercel --prod
```

Alternatively, connect this repository to the configured project in Vercel and deploy through its dashboard. Do not change the project root to `artifacts/dream`; its dependencies rely on the workspace root.

After publishing, obtain the real URL from Vercel, configure the Supabase redirect URLs above, and verify signup/email delivery before inviting real attendees.
