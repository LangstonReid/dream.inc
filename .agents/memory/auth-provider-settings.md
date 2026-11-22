---
name: Supabase email configuration
description: Provider-side requirements for confirmation delivery and environment-correct account return links.
---
Treat Supabase Auth email configuration as part of the account flow, not just the frontend implementation.

**Why:** Account confirmation code can pass checks while provider settings still send people to localhost or restrict delivery to authorized team recipients. Dream's provider configuration had both conditions despite successful signup API responses.

**How to apply:** Verify the canonical deployed Site URL, explicit callback paths for approved deployment aliases and the current authorized preview, and production SMTP or a configured email hook. Preserve compatibility with already-issued sign-in callback links. Do not allow arbitrary preview hosts, disable confirmation, or infer inbox delivery from an accepted API request.

## Approved account-email identity

Use **Dream <hello@dream.inc>** for Supabase account emails, delivered through Resend with a send-only credential restricted to the verified Dream domain.

**Why:** The user explicitly selected this sender. The domain was already verified, so connecting account delivery did not require DNS changes or a paid-plan change.

**How to apply:** Keep the SMTP credential private to the provider configuration, not frontend code. Obtain approval before changing the sender identity, DNS, or paid services. Test recipients and test passwords do not belong in project memory.

## Verify signup separately from sign-in

A delivered magic-link sign-in email does not verify new-attendee signup confirmation.

**Why:** Existing-account sign-in was confirmed successfully while the invite-based new-account confirmation path still lacked end-to-end evidence. Already-confirmed addresses can receive a neutral signup/resend response without another confirmation email.

**How to apply:** Use the reported live invite and an explicitly approved, unused inbox for a normal signup. Verify the actual confirmation email, return destination, and membership save. Never delete or reset an existing account merely to make that test possible, and never silently convert a fictional demo invite into a live invite.

## Returning attendees must not get stuck at signup

An attendee who starts with “Create account” but already has a confirmed account must be able to continue the same invite using secure email access, without changing their existing password or profile.

**Why:** The reported failing invite used an already-confirmed address. Requiring a new inbox would avoid that real failure rather than fix it; a neutral duplicate-signup response does not mean another confirmation was sent.

**How to apply:** Test the supplied address as a returning-attendee case when appropriate, preserving the original invite destination. Keep new-account test evidence separate. Email-code verification must use the requested email action, and code length must follow provider settings rather than assuming six digits; this provider has used eight-digit codes.

## Mail scanners must not spend links

Authentication emails should open a passive Dream page. Verify only on an explicit button press or code submission, and deploy that callback before switching provider templates.

**Why:** A real mailbox scanner fetched the provider's direct verification link before the recipient, burning the one-time credential. Switching templates against the old callback could still spend links on page load.

**How to apply:** Preserve redirect destinations and keep credentials out of server-visible URLs. Test both reset and signup with provider-admin generated links, two ordinary GETs, and browser verification with no real email. For secure email changes, prefill the address receiving each message, not the same account address for both codes.

## Keep attendee email credentials out of saved mail

Brand and render event email content before attaching a password-free link. Persist only the ordinary destination in retry snapshots.

**Why:** A raw link stored in an outbox grants the same access as a forwarded email; regenerating it differently on retries also defeats provider deduplication.

**How to apply:** Add the stable link immediately before transport. Leave Supabase account templates and organizer sign-in separate. Enable attendee links only after both the passive page and its protected exchange are ready on the canonical site.

Supabase's recovery verification emits `PASSWORD_RECOVERY`, not `SIGNED_IN`. Treat it as a sign-in for loading the authenticated account; otherwise the password form can depend on the timing of the first background account fetch.

When Supabase has no explicit email redirect, `.RedirectTo` can equal `.SiteURL` instead of being empty. Treat both as a default and append the callback path. The Management API's `mailer_templates_custom_contents` is a map of derived booleans, not another copy of the template bodies.
