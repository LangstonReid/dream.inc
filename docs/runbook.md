# Dream pilot runbook

## Create the room and invite people
Sign in normally as the organizer. Create an event from New event, check its name, host and local timezone in Settings, and copy its persistent join link from the Dashboard banner. Open that exact link on a phone before sharing it. Attendees enter three Dreams and three Gives, confirm their email when requested, and return to finish saving their event profile. Original background text and résumé files stay on their device.

## Review and introduce
On Dashboard, People lists completed attendees. Matches shows suggestions at the event's 50, 60 or 75 strictness band, with any below-band additions explicitly identified. The normal matching floor remains **20 completed members**. Below that floor, explain the waiting message; do not promise the three-person trial will show public suggestions.

Accept only a pair whose displayed Dream and Give fit. Suggested changes to Intro sent; after one attendee agrees it becomes One said yes; after both agree it becomes Introduced. Before both agree, attendees see first names and a private reason, not the counterpart's contacts. Both yes responses unlock contacts and count the contribution once. Email delivery must be checked through webhook-backed delivery logs, not the organizer status alone.

## Check the worker
The production origin is `https://live.dream.inc`, last verified from deployment metadata on November 18, 2026. Check `/api/healthz`. A 503 requires attention. After the launch-health rollout, readiness reports running jobs over ten minutes, more than three recent failures, missing email webhook activity while mail was submitted, and organizations at 90% of their budget including open reservations. Historic failures without a recorded transition time cannot be accurately assigned to an hour.

**Hosting:** the owner published the approved always-on configuration. Deployment metadata verified a successful Reserved VM deployment, and live health includes healthy launch readiness. The delayed no-provider probe passed after five idle minutes with the preview API stopped and owner-confirmed closed Dream tabs; see the Phase 6 progress report for timestamps and the browser-observation limitation. For any repeat proof, stop the preview API worker: it shares the hosted queue and must not be mistaken for the live worker. Real organizer digests remain dry-run only.

## If work appears stuck
Check provider/worker revisions, queue state, run-after time, scope pause, the 20-member floor and committed budget. Preserve unknown spending reservations; never release them solely because they are old. Provider throttling keeps its durable retry. Do not reset a job lease, reopen a paid pass or bulk retry a QA scope without explicit authority. Capture the health response and use the existing scoped maintenance commands only after reviewing their guards.

## Budgets and alerts
**Live messages:** after both members accept, Say hello opens the durable conversation. Messages shows previews and unread badges; Enter sends, Shift+Enter adds a line. Messages are plain text, up to 2000 characters, with 30 sends per person/conversation/hour. Optional message emails are controlled in Messages. The outbox waits ten minutes, suppresses already-read messages and combines unread content into at most one email per recipient/conversation/hour. `notification_log` records nudge submissions; `message_log` records webhook delivery/bounces. Do not edit queue or read timestamps for a live test. Migration 038 isolates new nudges from old workers; publish the updated application before expecting unattended delivery. Inspect the QA evidence with `pnpm exec tsx scripts/phase8-evidence.ts` (read-only). Deleting an account replaces that sender's retained messages with `Message removed` and closes the anonymized thread.

**Signup receipts:** successful real-event onboarding queues one “You’re in” email per person/community. A repeated profile save does not resend it. It uses the verified sender, stable provider idempotency key and the same delivery webhook/message log as introductions. The new dispatcher must be included in the published worker; migration 037 alone queues but does not send. Existing accounts are not bulk-backfilled. The service-only `scripts/send-membership-confirmation.ts --scope SCOPE_UUID --email MEMBER_EMAIL` command is dry-run by default; add `--confirm` only for an explicitly authorized recovery.

New organizations default to 500 cents. The real trial is separately limited to 100 cents; the Thanksgiving organization is authorized for a 1000-cent organization budget once its identity is known. A budget is not permission to run an uncapped pass. No Thanksgiving event was found by name in the initial hosted check; no unrelated organization was changed.

Migration 036, already applied, installs the real-trial allowance atomically when a normally authenticated organizer creates the exact event **Real PoD Pizza Dinner**. It allows only one such trial, counts all actual spend plus unresolved reservations for its scope, and preserves organization and QA budget guards. Renaming the event cannot bypass its cap. No trial opens merely by applying the migration. A closed trial refuses further paid reservations; closing never erases old liabilities. Inspect without changing anything:

`pnpm exec tsx scripts/real-event-trial-status.ts`

UptimeRobot's Dream worker health HTTP/S monitor targets `https://live.dream.inc/api/healthz`, with five-minute checks and an email notification contact. The owner confirmed receipt of its test notification. Keep non-200 responses treated as failures; root-page availability alone does not cover queue/budget/webhook health. Recheck the URL and notification contact after any monitoring change. The test notification did not induce a real outage.

To raise an explicitly authorized real organization's budget, first run the dry run below with its exact identity and current budget. After checking the printed target, repeat with `--confirm`. This changes only the organization limit, not a trial/pass cap; it does not spend money or release reservations. Do not use it on QA organizations.

`pnpm exec tsx scripts/set-org-budget.ts --organization ORGANIZATION_UUID --name 'EXACT_ORGANIZATION_NAME' --from CURRENT_CENTS --cents NEW_CENTS`

## Roll back and retain evidence
Use Publishing to restore the last known-good application deployment, then verify health and matching revision. Supabase schema migrations are separate from application publishing: never assume restoring an app undoes a migration. Prefer a reviewed forward database correction; do not delete labels, versions, ledger or delivery history. Keep both QA fixtures until the owner separately authorizes removal. The original `pnpm qa:remove --confirm` only targets Dream QA; it is not a validated Founder dinner cleanup command.

## Current launch acceptance
CP-4's observed introduction loop and repeated-accept regression are recorded in the combined checkpoint report. The always-on idle proof and external monitor test-email receipt have passed; fresh real-event signup/onboarding evidence is still required. Live messaging is a later phase and is not covered by this runbook's current acceptance.
