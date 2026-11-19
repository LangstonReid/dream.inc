---
name: Testing handoff contexts
description: Avoid assuming an interactive handoff authenticated a separate attendee browser context.
---

When a real-account test needs owner sign-in, verify the intended browser context and account after handback before taking actions.

**Why:** In this workspace, the organizer context was signed in while a separately created attendee context remained unsigned-in after a handoff returned control. The handoff result alone did not establish attendee authentication.

**How to apply:** Prefer the original primary tab for an interactive sign-in handoff when context targeting is unclear. Freshly observe the route and account after control returns. Stop on a declined takeover; never substitute a minted session or silently act as the organizer.

For two-account verification, the shared handoff can continue targeting the original primary context even after a tester creates a second tab/context. Merely naming the second tab in the handoff message does not select it.

**Why:** The first account authenticated normally, but a subsequent handoff left the isolated second context signed out. Repeating that handoff without changing its target did not establish the second identity.

**How to apply:** Preserve the first legitimately authenticated browser session in an independent context if the browser supports it, without printing session data or minting tokens. Prepare the original primary context for the second normal sign-in without globally signing out the preserved account. Re-verify both identities; a timed-out handoff is still blocked, not accepted.

A previously named tester does not guarantee that its browser state or connector authority survives a later request.

**Why:** An earlier tester could not continue because its connector authority differed; a replacement also had no old notebook page variables. Neither condition establishes a signed-in browser.

**How to apply:** When continuation is explicitly rejected for authority mismatch, use a new authorized tester and its fresh primary page. Keep that page for the handoff, and verify its actual account afterward rather than trying to recover unavailable browser variables.
