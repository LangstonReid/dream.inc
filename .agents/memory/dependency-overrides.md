---
name: Dependency override precedence
description: Preserve workspace dependency safeguards when fixing vulnerable transitive packages.
---

Add dependency overrides to the existing workspace override configuration, not a new root package.json override block.

**Why:** With this workspace's pnpm tooling, root package.json overrides replace the workspace override set rather than merging it. Introducing a separate block silently dropped existing platform exclusions and dependency safeguards and caused broad lockfile churn.

**How to apply:** For transitive vulnerability fixes, check the effective override set in the generated lockfile and preserve existing rules. Prefer a compatible fixed version over unrelated dependency upgrades.
