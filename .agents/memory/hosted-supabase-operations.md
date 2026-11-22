---
name: Hosted Supabase operational constraints
description: Why production fixture operations must stay bounded, scoped, and resumable.
---

Hosted fixture maintenance needs bounded, independently scoped transactions;
do not assume a large local-style transaction will fit the hosted query service.

**Why:** The hosted SQL path rejected multi-command prepared requests and timed
out during the authorized synthetic-data cleanup. A direct connection also did
not establish a trusted TLS chain. Weakening TLS is not an acceptable workaround.

**How to apply:** Preserve positive fixture identification and real-account
exclusion in every mutation batch. Keep financial audits and anonymized
retention separate from disposable matching fixtures. Never broaden deletion
criteria just because the safer operation fails.

Keep a fictional pilot room visible to its organizer without opening public
registration or enabling email. The room's visible state, registration state,
and eligibility for automated matching are separate decisions.

**Why:** A fully populated rehearsal should exercise the matching desk without
adding real members or reaching anyone's inbox. A delivery skip alone still
creates queue records and can miss a newly added notification path.

**How to apply:** Use reserved non-deliverable addresses and enforce their
exclusion before writes to either outbox. For bounded paid fixture work, keep
the original ledger window when resuming partial work, and count unresolved
reservations before each provider call. Skip exhausted invalid classifications
and report them instead of relabeling a whole room or inventing data.

Name the foreign key when embedding a relationship with links in both directions.

**Why:** Supabase could not choose a relationship between an entry and its versions when both ownership and current-version links existed. The ambiguous read blocked even a single-match operation before any paid request.

**How to apply:** Verify the exact hosted read and the named relationship before reserving spend for a repair.
