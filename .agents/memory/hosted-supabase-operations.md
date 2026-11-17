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
