---
name: Supabase email configuration
description: Provider-side requirements for confirmation delivery and environment-correct account return links.
---
Treat Supabase Auth email configuration as part of the account flow, not just the frontend implementation.

**Why:** Account confirmation code can pass checks while provider settings still send people to localhost or restrict delivery to authorized team recipients. Dream's provider configuration had both conditions despite successful signup API responses.

**How to apply:** Verify the canonical deployed Site URL, explicit callback paths for approved deployment aliases and the current authorized preview, and production SMTP or a configured email hook. Preserve compatibility with already-issued sign-in callback links. Do not allow arbitrary preview hosts, disable confirmation, or infer inbox delivery from an accepted API request.
