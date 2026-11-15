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
