# Event details and logos

## Rollout

1. Use the Supabase CLI to review pending migrations and apply `20261122004400_event_details_and_logos.sql` before publishing the new app. If the preceding email sign-in migration has not been installed, it will also be pending. This migration creates the public `event-logos` Storage bucket and adds service-only functions and restrictive Storage write policies. No bucket needs to be created in the dashboard.
2. The API uses the existing Supabase server credential; the web app uses the same configured project URL. No new secret, sender, or allowlist entry is needed for event logos. The server decodes and re-encodes the image as PNG, limits width and height to 512 pixels, and strips file metadata before upload. Path segments are the database organization ID, event ID, and a random revision ID. Clients cannot upload directly to the bucket or submit a logo URL.
3. Once the app is published and `/api/event-logo` is available on the Supabase Site URL, copy `supabase/templates/confirmation.html` to **Supabase Dashboard → Authentication → Email Templates → Confirm signup**, keeping the existing subject. The only addition is the optional event mark from the app’s own endpoint. The scanner-safe callback, verification code, sender and other templates do not change. Organizer signup without an invite and account-wide recovery do not carry event branding. To roll back the template, remove only the first `{{ with .Data.invite_event_key }}` line.

Introduction, introduced, reminder and membership-complete emails are rendered by Dream and require no template setup. An email client that blocks remote pictures might not show the mark. Existing emails are not rewritten. Removing or replacing a logo clears its reference before attempting to delete the previous object; a cached old object may remain visible for a time. If the server cannot tell whether a new reference was committed, it retains the uploaded revision rather than risking a broken logo.

## Demo date

`scripts/sql/demo-live-accounts-date-label.sql` is deliberately separate from the schema migration. It affects exactly the existing `Demo: Live Accounts` event with token `real-pod-pizza-dinner` if its label is still `Date to be announced`. This is the rollback, guarded so a subsequent date-picker edit will not be reverted:

```sql
UPDATE public.events
SET presentation = jsonb_set(presentation, '{dateLabel}', '"Date to be announced"')
WHERE token = 'real-pod-pizza-dinner' AND name = 'Demo: Live Accounts'
  AND presentation->>'dateLabel' = 'Sample event'
  AND presentation->>'dateOverride' IS NULL;
```

## Isolated verification

`pnpm --filter @workspace/dream-backend run test:event-branding` exercises the real HTTP handler, image decoder, event SQL, and Storage policies against fixtures. Browser verification requests only local assets or explicitly intercepted fixture endpoints. `go run src/server/tests/render-event-confirmation.go` checks the Supabase template using Go's HTML template engine. No emails are sent by these checks.
