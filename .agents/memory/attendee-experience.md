---
name: Attendee experience scope
description: Product rules for white-label attendee onboarding and the current frontend-only implementation scope.
---

Attendees must see the organizer's event identity, logo, and colors throughout onboarding and the portal, never Dream as a platform brand. Account collection belongs at the end of onboarding, after goal and background capture.

**Why:** The user supplied a revised attendee specification that explicitly replaces the previous Dream-branded attendee experience.

**How to apply:** Keep Dream branding on marketing and organizer/admin screens only. Do not expose developer role-switching controls in attendee screens.

The latest user instruction is: "Don't build or connect any backend, just build front end."

**Why:** The user changed scope after initially approving live services. The attached specification still contains backend requirements, but the explicit message overrides them.

**How to apply:** Use browser-only persistence and clearly identified previews for account creation, goal drafting, file selection, and matching. Do not activate provisioned auth, AI, storage, or email services unless the user later explicitly requests backend work.

The typed path should collect three distinct dreams, then ask one or two targeted follow-ups for each dream individually. Attendees must review preselected suggested contributions after optional links and before the matching explanation.

**Why:** The user clarified that the initial three fields represent separate dreams, not three questions about one dream, and wants to approve what the system thinks they can offer.

**How to apply:** Preserve each dream's identity through follow-ups and review. Suggest contributions from actual background evidence, keep unchecked items out of the final profile, and never treat aspirations as proven expertise.

The user explicitly chose "Frontend only with local analysis" for resume and LinkedIn-based suggestions.

**Why:** They approved browser-local analysis rather than changing the project's frontend-only scope.

**How to apply:** Read supported resume contents locally and use pasted profile text for LinkedIn. Disclose rule-based inference and unsupported formats; do not fetch profile URLs or activate remote AI, uploads, or backend services.

“Here's what we heard” must start with unchecked goal suggestions and prominently require attendees to select 3–5. This does not change the separate contribution checklist's checked-by-default policy.

**Why:** The user reversed automatic goal selection and expanded the review range so attendees make an explicit choice.

**How to apply:** Keep three initial dream inputs, preserve explicit selections on refresh/back, and retain all 3–5 selected goals in the completed profile without truncating to three.

Attendees should be able to paste unformatted LinkedIn/resume text, then review and edit an organized overview before continuing.

**Why:** The user wants clear copy/paste instructions and a readable suggested structure instead of requiring attendees to format their own source text.

**How to apply:** Preserve original text separately, use conservative local formatting with editable titles and bullets, avoid invented facts, and base contribution suggestions on the attendee-approved version.
