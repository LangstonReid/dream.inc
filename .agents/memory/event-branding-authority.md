---
name: Event branding authority
description: Live event identity and logos have canonical ownership, while account-wide authentication remains unbranded.
---
For live events, keep the invite token stable and make organizer edits to event details canonical in both the organizer and attendee views. Keep sample and local branding preferences separate from live identity.

**Why:** A stale organizer preference can otherwise make the portal and the public invite disagree. Direct public-bucket client writes also bypass the server checks for actual image bytes.

**How to apply:** Treat public logos as validated server writes, projected only from verified event references. Do not accept custom image URLs for live screens or email. Use initials if no logo is saved. Attach event branding only when the email is scoped to a specific event, not for account-wide recovery.
