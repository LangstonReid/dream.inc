---
name: OpenAI schema references
description: Provider-specific reference restrictions when sharing large structured-output enums.
---

OpenAI structured-output references must point to named definitions at the top level, not arbitrary nested property paths.

**Why:** The provider rejected an otherwise valid JSON Schema reference into another property's array items with HTTP 400. Named top-level `$defs` were accepted. Repeating the person-tag enum instead would unnecessarily inflate enum counts and request size.

**How to apply:** Register shared types as named definitions when generating classifier schemas. Check that generated references target top-level definitions, preserve kind-specific enum validation, and keep scorer contracts unchanged unless the owner authorizes changes.

For Zod 4 schemas, use its native JSON Schema conversion with a local metadata registry for named shared types.

**Why:** The legacy `zod-to-json-schema` package advertises a Zod 4 peer range but its converter expects Zod 3 schema objects. Passing native Zod 4 objects is incompatible. Local registries also avoid metadata leaking between schema generations.

**How to apply:** Verify both Dream and Give classifier references and the scoring request's strict object structure when upgrading validation libraries. Do not change model choices or prompts as part of dependency maintenance.
