---
name: OpenAI schema references
description: Provider-specific reference restrictions when sharing large structured-output enums.
---

OpenAI structured-output references must point to named definitions at the top level, not arbitrary nested property paths.

**Why:** The provider rejected an otherwise valid JSON Schema reference into another property's array items with HTTP 400. Named top-level `$defs` were accepted. Repeating the person-tag enum instead would unnecessarily inflate enum counts and request size.

**How to apply:** Register shared types as named definitions when generating classifier schemas. Check that generated references target top-level definitions, preserve kind-specific enum validation, and keep scorer contracts unchanged unless the owner authorizes changes.
