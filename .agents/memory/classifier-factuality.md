---
name: Classifier factuality
description: Valid structured labels do not prove factual role assignment; isolate side-specific evidence and audit semantics before full reruns.
---

Treat structured-output compliance and factual accuracy as separate acceptance checks.

**Why:** QA labels passed nonempty-field, taxonomy-kind and modality-shape checks while still assigning unrelated audiences and domains. Even increased nano reasoning and explicit warnings inferred ownership from managing practices.

**How to apply:** Require a small representative semantic test before a full paid rerun. Check identity, audience, modality and unsupported attributes against actual supplied evidence, not just valid taxonomy IDs. Do not automatically substitute a nearby approved role for an unknown, more accurate role.

Keep Dream-only SELF evidence out of Give-provider classification inputs.

**Why:** A legacy fixture's recipient identity in SELF contaminated provider identity despite a prompt specifying WHAT plus PROOF as the only provider evidence.

**How to apply:** Route only applicable facts to each classification task; audit fixture metadata for contradictory roles. Prompt instructions alone do not reliably neutralize misleading input fields.
