# Dream authentication email templates

Install **after** the published Dream `/auth/callback` page shows a confirmation button and does not verify automatically. Do not install these against the older callback. Links already issued with a direct Supabase verification URL cannot be repaired. Request a fresh message after cutover.

1. In the project’s Supabase dashboard, open **Authentication → Email Templates** (`/auth/templates`). Paste each file below into the matching **Body** field. Keep the existing subjects, sender, SMTP settings, cooldown, and secure email change setting.

   | Supabase template | Paste this file | Management API field |
   | --- | --- | --- |
   | Confirm sign up | [confirmation.html](confirmation.html) | `mailer_templates_confirmation_content` |
   | Reset password | [recovery.html](recovery.html) | `mailer_templates_recovery_content` |
   | Magic Link | [magic-link.html](magic-link.html) | `mailer_templates_magic_link_content` |
   | Change Email Address | [email-change.html](email-change.html) | `mailer_templates_email_change_content` |
   | Invite user | [invite.html](invite.html) | `mailer_templates_invite_content` |
2. In **Authentication → Sign In / Providers → Email**, set **Email OTP Length** to **6** (`mailer_otp_length: 6` in the Management API). The app also accepts older eight-digit codes. The SMTP rate limit remains unchanged.
3. Keep the production Site URL and existing callback redirect allowlist. Keep sender click tracking off so the mail provider does not rewrite the URL.

The address and token hash go in the URL fragment, which a plain HTTP GET does not send to Dream. The app clears the fragment before loading the page and submits verification only after a person presses the button or enters a code. In a secure email change, the code is tied to the address that received it. Both confirmations are still required.
