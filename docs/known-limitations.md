# Current pilot limitations

This describes the current verified state. A working fixture demonstration does not mean the real-event launch checkpoints have passed.

## Launch gates still open

- The successful production deployment is verified as Reserved VM with healthy launch readiness. A delayed no-provider job completed after five idle minutes with the preview worker stopped and owner-confirmed closed tabs. This proves unattended job processing, not real-event paid matching or monitoring alert delivery.
- Live health exposes the queue, webhook and budget readiness checks. UptimeRobot monitors the correct health endpoint every five minutes, and the owner confirmed a test email arrived. An actual outage/recovery notification was not induced or observed.
- Fresh organizer email confirmation returned to the correct signed-in destination, and a controlled empty event persisted after reload. The selected real owner completed normal sign-in and created Real PoD Pizza Dinner, whose empty state persisted with its automatic 100-cent trial cap. Fresh attendee draft/confirmation persistence and the full real-event trial remain unverified.
- Real PoD Pizza Dinner has a separately enforced 100-cent allowance when created normally. The trial is not complete merely because that guard was deployed.
- Matching requires 20 completed members. A three-person trial should show the floor message, not populated public suggestions.
- Unknown spending reservations remain liabilities. They are not released solely because they are old.

## Do not promise these as completed production features

- **In-app messaging:** live threads, realtime subscriptions, unread tracking, delayed nudges, rate limits and deletion redaction are implemented and regression-tested. The first authenticated thread shows Live; the second QA sign-in timed out, so the actual two-client exchange and ten-minute inbox acceptance have not passed. Publishing the updated worker is also still required. See `mvp-checkpoints/CP-8-progress.md`.
- **Impact reports and verified outcomes:** a profile counter or organizer view is not independent proof that a dream was achieved or that an introduction caused an outcome.
- **Billing:** no verified production checkout, subscription lifecycle or customer invoicing is included in this pilot.
- **White-label email domains:** organizer branding controls do not provision an organizer-owned sending domain. Mail uses the configured, verified Dream transport.
- **Custom domains per organizer:** not provisioned as part of this pilot.
- **Automatic profile import from LinkedIn:** a URL is not evidence that its private content was fetched. Attendees supply the text or files supported by the existing onboarding flow.
- **Security certifications:** no certification is claimed merely because access controls and privacy safeguards exist.

## Operational boundaries

- Organizer digests remain dry-run only, even when a scheduled digest draft exists.
- Current dry runs report configuration issues for some rooms. Resolve a room's reported issue before promising its digest schedule; this is separate from the verified Founder dinner configuration.
- Provider acceptance is not inbox delivery. Delivery evidence comes from the webhook and, for controlled acceptance tests, the actual inbox.
- Historical failed jobs without a recorded transition timestamp cannot be accurately assigned to a particular hour by the new health check.
- The Thanksgiving organization has not been positively identified. Its authorized 1000-cent budget must not be applied to an unrelated organization.
- Both QA fixtures remain intact. The owner has not authorized their removal.
- The legacy Dream QA removal command is not a validated Founder dinner removal command.

See `mvp-checkpoints/CP-6-progress.md` for the current checkpoint evidence and `runbook.md` for operation and recovery.
