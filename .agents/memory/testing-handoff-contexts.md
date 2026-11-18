---
name: Testing handoff contexts
description: Avoid assuming an interactive handoff authenticated a separate attendee browser context.
---

When a real-account test needs owner sign-in, verify the intended browser context and account after handback before taking actions.

**Why:** In this workspace, the organizer context was signed in while a separately created attendee context remained unsigned-in after a handoff returned control. The handoff result alone did not establish attendee authentication.

**How to apply:** Prefer the original primary tab for an interactive sign-in handoff when context targeting is unclear. Freshly observe the route and account after control returns. Stop on a declined takeover; never substitute a minted session or silently act as the organizer.

A previously named tester does not guarantee that its browser state or connector authority survives a later request.

**Why:** An earlier tester could not continue because its connector authority differed; a replacement also had no old notebook page variables. Neither condition establishes a signed-in browser.

**How to apply:** When continuation is explicitly rejected for authority mismatch, use a new authorized tester and its fresh primary page. Keep that page for the handoff, and verify its actual account afterward rather than trying to recover unavailable browser variables.
