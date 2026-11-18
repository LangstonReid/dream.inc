# Phase 6 progress

This is an implementation progress record, **not a passing CP-6 or CP-7 report**.

## Verified so far
- Owner-observed CP-4 attendee privacy and mutual contacts, hosted unlock and capacity 1, delivered introduction emails, and an authenticated repeated-accept API regression are recorded in `CP-3-and-CP-4.md`.
- Additional raw-table privacy was identified after the first projection fix. Migration 034 now prevents participants reading pending or one-sided raw match rows while preserving organizer access and post-unlock participant access. It was applied to hosted Supabase through CLI.
- The expanded consent regression uses participant identity claims under the authenticated database role. Pending and one-sided direct reads return no row; authorized organizer and mutually introduced participant reads work.
- Task #31 began with one batched owner-input request covering hosting consent/publish clicks, two real participants, fresh controlled signup inboxes, alert receipt and normal attendee taps.
- Production was verified as public Autoscale at `https://live.dream.inc`. An always-on Reserved VM was recommended, not silently enabled.
- Launch-health implementation and isolated SQL tests cover running age independent of lease renewal, four failures within an hour, stale webhook detection, actual cents plus unresolved reservations, and access denial for attendees.
- Migration 035 was applied to hosted Supabase. The restarted preview endpoint returns HTTP 200 with readiness healthy, zero stuck jobs, zero recent failures, current webhook activity and zero low-budget organizations. The published endpoint still uses the prior application build and does not yet include readiness; publishing is still needed.
- Verification: 67 of the expanded 68-test suite passed initially; the remaining privacy test still expected the deliberately removed pending raw-row access. Its expectation was corrected to require zero pending raw rows and its focused rerun passed. Backend compilation, workspace typecheck, copy policy, server boundary, production-style build and configured-key bundle isolation passed.
- Privacy copy now explicitly distinguishes local background/résumé files from approved Dream and Give text processed by a third-party matching service.
- No event name containing Thanksgiving was found in the initial hosted check. No budget target was guessed.
- The existing organization schema already defaults to 500 cents.
- The owner supplied both real participants and fresh signup inboxes, named **Real PoD Pizza Dinner**, and approved always-on hosting. Personal inbox details are intentionally omitted from this public report.
- Read-only preflight found neither supplied signup address in Supabase Auth and found no existing event with the exact real-trial name. A single normal organizer signup was then submitted through the live UI; it reached **Check your email**, without a visible error. Confirmation was initially pending; the subsequent handoff result is recorded below. No session was minted and no account was automatically confirmed.
- After the owner's email-verification handoff, a fresh browser observation confirmed the intended new organizer's identity, a signed-in sidebar and the preserved `/org/events/new` destination. This closes the fresh organizer's confirmation/return check, not event creation or the attendee signup check. The empty event form was inspected without inventing a host invitation, date or location.
- Reserved VM is now the schema-validated project target. The current successful published deployment is still Autoscale; a new owner publish remains necessary.
- Migration 036 was applied selectively through Supabase CLI. It creates no trial immediately; normal creation of the one named real event atomically installs its separate 100-cent cap before entry capture. Actual spend plus unresolved reservations count toward that cap, event renaming cannot evade it, and organization/QA guards remain in force.
- Five focused budget/worker tests passed, covering the new trial, existing Founder dinner cap, single-introduction cap, actual-cost settlement and the entryless no-provider sentinel. Backend compilation, copy policy and client-bundle secret isolation also passed. No provider calls were made by this work.
- The fresh organizer then saved one clearly labeled, empty controlled signup-check event. After reload, its host, sidebar listing and People 0 / Matches 0 persisted. No invite was shared and no matching entries were added. This verifies normal organizer event creation and reload persistence, not a subsequent sign-in cycle.
- The owner selected their existing organizer account for the real trial. Read-only lookup identified its sole organization as **Loft Party**, with its unchanged 500-cent budget. No personal inbox addresses are recorded here.
- The browser signed out of the fresh organizer and requested one normal owner sign-in code. The handoff timed out; a fresh observation still showed confirmation pending. No event was created under a substitute identity, no code was resent, and no session was fabricated.
- The three-minute real-event walkthrough and current limitations are drafted in `../demo-script.md` and `../known-limitations.md`. They explicitly branch on the 20-member floor and do not claim CP-6/CP-7 passed.
- The guarded real-organization budget command passed an isolated SQL regression: exact identity/current-budget checks, actual plus unresolved liability retention, protected QA organizations and quoted organization names. A hosted dry run confirmed the existing real organization remains at 500 cents with no committed spend; no live budget was changed.
- The owner reopened browser verification after the earlier browser expired, completed normal sign-in, and returned to `/org/events/new`. Fresh observation verified the intended existing organizer identity before any event creation.
- **Real PoD Pizza Dinner** was created once through that organizer's normal form and persisted after reload, hosted by Langston Reid, with date and location left unspecified. Its invite is `https://live.dream.inc/i/real-pod-pizza-dinner`; People and Matches both remain zero. No invitation was sent.
- Read-only trial status confirmed the event's separate 100-cent cap was attached automatically: zero committed cents, 100 remaining, zero completed members and no queued, running, done or failed jobs. No provider calls were made.
- After the owner's publish confirmation, deployment metadata verified a successful public Reserved VM deployment. The live health endpoint now includes readiness: healthy, zero stuck jobs, zero recent failed jobs, webhook not stale and zero low-budget organizations. Provider remains `openai`, matching revision `score-total-k30-v1-20261118`, and organizer digest delivery remains disabled. This verifies the published hosting/update, not the five-minute idle proof.

## Pending owner and deployment evidence
- Five-minute no-user-traffic job proof with the preview worker stopped. Reserved VM publication and live health are now verified.
- External monitor on `/api/healthz`, owner-confirmed test alert to the approved address.
- Fresh attendee signup and confirmation-return persistence evidence.
- The real participants' own approved entries and completed real-trial evidence. The event and its separate cap now exist; no participant profiles have been added.
- Identifying the Thanksgiving organization before setting its 1000-cent budget.

No paid requests, cleanup, authentication bypasses or fixture renames were used in this work. CP-6 and CP-7 will be reported together only once the requested evidence exists. Phase 8 acceptance has not been claimed.
