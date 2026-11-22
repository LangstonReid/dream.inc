---
name: Matching AI model policy
description: User-selected role-specific model policy and prohibition on enabling paid AI automatically.
---

Use mini-class models for Stage B's five-dimension judgments and, under the November 17 MVP introduction-loop specification, typed-slot classification. Keep separately configured roles even when the selected models are the same.

**Why:** The user initially chose mini for judgments and nano for classification, then explicitly authorized switching labels to mini after nano's factuality failures. Later corrections authorize complementary-mirror instructions, formatting retries, and an equal-weight server total: round(sum of five dimensions times 2), bounded to 0–100. Provider totals are audit-only, never used for ranking.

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

Keep introduction copy separate from the short scoring explanation.

**Why:** The owner wants one readable sentence naming both attendees and explaining what each brings. The scoring explanation limit previously cut those sentences off mid-thought.

**How to apply:** Use first names only and allow 22 words consistently across the attendee match, conversation, and introduction emails. Keep the scoring explanation limit and weights unchanged, and preserve pre-consent sanitization.
