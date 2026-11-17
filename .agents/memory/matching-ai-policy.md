---
name: Matching AI model policy
description: User-selected role-specific model policy and prohibition on enabling paid AI automatically.
---

Use a stronger mini-class model for Stage B's five-dimension judgments and a cheaper nano-class model for controlled-vocabulary typed-slot classification. Do not collapse them into one global text model just to minimize price.

**Why:** The user explicitly chose GPT-5 mini for judging whether a Give moves a Dream forward, and GPT-5 nano for schema-validated classification on November 15, 2026.

**How to apply:** Honor the separate roles when preparing provider changes. The selected GPT-5 snapshots are documented for retirement on December 11, 2026; obtain approval for replacements rather than silently changing the quality/cost choice. Never change provider settings or make new paid calls without authorization. Explicitly requested QA conversion, relabeling and rescoring authorize that QA work within its existing budget, not unrelated paid operations.

The owner controls both setting the direct key/provider and authorizing the
subsequent conversion. Preparing a switch, a QA dataset, or an estimate is not
permission to activate it.

**Why:** On November 16, 2026 the owner explicitly said they would set the key
and provider themselves, then tell the agent when to run the switch.

**How to apply:** Leave activation to that later instruction. Usage must represent
actual response token costs; budgets include actual costs plus unresolved
reservations, not settled estimates counted again.

Use the owner's `OPENAI_API_KEY` as Dream's sole OpenAI credential; do not fall back to managed-provider keys.

**Why:** The owner explicitly requested their own key be the main and only OpenAI key.

**How to apply:** Preserve direct OpenAI authentication for the application. Saving or replacing this credential alone does not authorize paid calls or provider activation.
