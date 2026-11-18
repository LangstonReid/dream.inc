---
name: Consent privacy boundary
description: Verify hidden contacts in prose and direct database paths, not only UI fields.
---

Treat pre-consent contact privacy as a data-access boundary, including free-text reasons and direct authenticated table reads.

**Why:** Field-level consent projections passed benign-fixture checks while saved prose could still contain contacts; sanitizing the application response alone left a direct table-read bypass.

**How to apply:** Include adversarial reasons and normal participant identity claims in privacy regressions. Verify both safe API projections and RLS/table access before consent, after one yes, and after mutual unlock. Preserve explicitly authorized organizer access.
