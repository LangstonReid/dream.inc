---
name: Attendee experience scope
description: Product rules for branded onboarding, exactly three Dreams and Gives, private background analysis, and authorized relational activation.
---

Invite/onboarding pages use the organizer's event identity, logo, and colors, never Dream as a platform brand. The attendee portal is person-first: attendee identity at top left and joined events near the bottom of navigation. Account collection belongs at the end of onboarding.

**Why:** The user requested organizer-branded onboarding, then clarified that the portal should represent the person across all their events rather than a single event.

**How to apply:** Keep Dream branding on marketing and organizer/admin screens only. Keep event context visible without making it the portal's primary identity. Do not expose developer role-switching controls in attendee screens.

Message composer drafts and last-opened-thread choices must not be persisted in session storage. Drafts intentionally live in memory per thread.

**Why:** The owner explicitly requested in-memory drafts and route-driven inbox selection instead of saved browser-session navigation state.

**How to apply:** Keep unsent drafts when switching threads, but do not treat clearing them on a full reload as a persistence bug. Do not introduce storage-based thread selection when changing inbox routing.

The owner authorized live OpenAI matching conversion and explicit Dream QA relabel/rescore passes. This supersedes the earlier stub-only matching brief, but does not authorize unrelated paid work, higher budgets, or uploading private browser-local background documents.

**Why:** The owner explicitly authorized the provider switch and subsequent QA classification audit on November 16, 2026. Their separate local-background privacy decision remains in force.

**How to apply:** Wire the existing screens through data adapters without redesigning layouts or components. Change copy only where the activation brief explicitly permits it. Do not upload browser-local drafts, background text, or demo data. Read the optional OpenAI key from plain server environment variables, not managed-AI credentials.

The typed path should collect three distinct dreams, then ask one or two targeted follow-ups for each dream individually. Attendees review preselected contributions after optional links and before the matching explanation. Every completed attendee profile must have exactly three Dreams and exactly three Gives.

**Why:** The user explicitly replaced the previous three-to-five Dream range and minimum-three Gives rule with exactly three of each in the November 15, 2026 brief.

**How to apply:** Enforce exactly three on both client and server, including profile edits. Use "Pick your 3 Dreams" and "Pick your 3 Gives" for validation copy. Preserve each dream's identity, ground contributions in actual evidence, exclude unchecked items, and never treat aspirations as proven expertise. Existing excess Dreams may be removed from the visible profile only in saved order after the first three, with their text preserved as deleted historical entries.

The user explicitly chose "Frontend only with local analysis" for resume and LinkedIn-based suggestions.

**Why:** They approved browser-local background analysis; permission to build matching infrastructure did not authorize uploading original resumes or pasted background.

**How to apply:** Read supported resume contents locally and use pasted profile text for LinkedIn. Do not fetch profile URLs, upload original background files, or activate remote AI. Save only the profile information the attendee explicitly approves.

“Here's what we heard” must start with unchecked goal suggestions and prominently require exactly three. This does not change the separate contribution checklist's checked-by-default suggestion policy, but exactly three Gives must be selected before completion.

**Why:** Explicit attendee selection remains required; the later exactly-three decision supersedes the earlier three-to-five range.

**How to apply:** Keep three initial Dream inputs and preserve explicit selections on refresh/back. Reject invalid counts instead of silently truncating new submissions. Treat the authorized historical-data migration separately from new attendee saves.

Attendees should be able to paste unformatted LinkedIn/resume text, then review and edit an organized overview before continuing.

**Why:** The user wants clear copy/paste instructions and a readable suggested structure instead of requiring attendees to format their own source text.

**How to apply:** Preserve original text separately, use conservative local formatting with editable titles and bullets, avoid invented facts, and base contribution suggestions on the attendee-approved version.

The attendee Matches view combines all joined events, independent of the active event used for profile editing. The latest profile progress request emphasizes giver impact, not dreams achieved or suggested matches.

**Why:** The user wants opportunities and accomplishments to accumulate across communities, not reset or appear scoped to the latest event.

**How to apply:** Preserve event context for future match actions, deduplicate totals appropriately, and distinguish suggested matches from explicitly self-reported fulfilled outcomes. Keep the profile reward lightweight and centered on opportunities offered and help delivered. Never portray accepting an introduction as achieving a dream.

The first Cohabs pilot is a co-living community whose residents often arrive in a new city without a social group. Guided onboarding must work for finding friends, local knowledge, and shared hobbies as well as for founder goals.

**Why:** Everyday help is central to the resident experience, not a fallback for people who cannot answer a business question.

**How to apply:** Put everyday choices first for residents and alumni, keep existing choices, and make each suggestion a specific activity with a plausible person. Treat sample Gives as optional examples the attendee must confirm, not as facts inferred from their background.
