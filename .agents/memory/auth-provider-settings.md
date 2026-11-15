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
