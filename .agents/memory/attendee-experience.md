---
name: Attendee experience scope
description: Product rules for white-label attendee onboarding, private local background analysis, and capture-only backend scope.
---

Invite/onboarding pages use the organizer's event identity, logo, and colors, never Dream as a platform brand. The attendee portal is person-first: attendee identity at top left and joined events near the bottom of navigation. Account collection belongs at the end of onboarding.

**Why:** The user requested organizer-branded onboarding, then clarified that the portal should represent the person across all their events rather than a single event.

**How to apply:** Keep Dream branding on marketing and organizer/admin screens only. Keep event context visible without making it the portal's primary identity. Do not expose developer role-switching controls in attendee screens.

The user requested Vercel hosting and Supabase persistence, then expanded the backend scope to preparation for matching: relational infrastructure, deterministic stub labeling/scoring, job queues, and a dormant paid provider. Real paid calls are not yet authorized.

**Why:** The infrastructure specification supersedes the earlier capture-only scope but explicitly says the UI is final and no provider key is available yet.

**How to apply:** Do backend work through data adapters without changing pages, components, copy, routes, layout or style. Keep stub mode as the default and make paid activation explicit. Do not silently upload browser-local drafts, background text or demo data. Preserve approved entries beyond three when adapting the older onboarding to three indexed matching slots; do not truncate profiles without consent.

The typed path should collect three distinct dreams, then ask one or two targeted follow-ups for each dream individually. Attendees review preselected contributions after optional links and before the matching explanation, and must keep at least three nonempty gives.

**Why:** The user clarified that initial fields represent separate dreams, wants to approve inferred contributions, and later made at least three gives mandatory.

**How to apply:** Preserve each dream's identity through follow-ups and review. Suggest contributions from actual background evidence, keep unchecked items out of the final profile, and never treat aspirations as proven expertise.

The user explicitly chose "Frontend only with local analysis" for resume and LinkedIn-based suggestions.

**Why:** They approved browser-local background analysis; permission to build matching infrastructure did not authorize uploading original resumes or pasted background.

**How to apply:** Read supported resume contents locally and use pasted profile text for LinkedIn. Do not fetch profile URLs, upload original background files, or activate remote AI. Save only the profile information the attendee explicitly approves.

“Here's what we heard” must start with unchecked goal suggestions and prominently require attendees to select 3–5. This does not change the separate contribution checklist's checked-by-default policy.

**Why:** The user reversed automatic goal selection and expanded the review range so attendees make an explicit choice.

**How to apply:** Keep three initial dream inputs, preserve explicit selections on refresh/back, and retain all 3–5 selected goals in the completed profile without truncating to three.

Attendees should be able to paste unformatted LinkedIn/resume text, then review and edit an organized overview before continuing.

**Why:** The user wants clear copy/paste instructions and a readable suggested structure instead of requiring attendees to format their own source text.

**How to apply:** Preserve original text separately, use conservative local formatting with editable titles and bullets, avoid invented facts, and base contribution suggestions on the attendee-approved version.

The attendee Matches view combines all joined events, independent of the active event used for profile editing. The latest profile progress request emphasizes giver impact, not dreams achieved or suggested matches.

**Why:** The user wants opportunities and accomplishments to accumulate across communities, not reset or appear scoped to the latest event.

**How to apply:** Preserve event context for future match actions, deduplicate totals appropriately, and distinguish suggested matches from explicitly self-reported fulfilled outcomes. Keep the profile reward lightweight and centered on opportunities offered and help delivered. Never portray accepting an introduction as achieving a dream.
