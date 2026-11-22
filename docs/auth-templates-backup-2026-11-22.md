# Dream production auth email settings backup, 2026-11-22

Supabase project: `pxmldbfpxrcstyguedsh`. This is the exact configuration for the five templates, their subjects, and OTP length before installing the scanner-safe email links. It does not include SMTP credentials or unrelated Auth settings.

To restore only these settings, use the JSON below as the request body for `PATCH https://api.supabase.com/v1/projects/pxmldbfpxrcstyguedsh/config/auth` with an authorized Supabase Management API token, then read the configuration back. Restoring these templates reintroduces links that can be consumed by mailbox scanners.

```json
{
  "mailer_otp_length": 8,
  "mailer_subjects_confirmation": "Confirm your Dream email",
  "mailer_templates_confirmation_content": "<h2>Confirm your email address</h2>\n\n<p>Follow the link below to confirm this email address and finish signing up.</p>\n<p><a href=\"{{ .ConfirmationURL }}\">Confirm email address</a></p><hr style=\"border:0;border-top:1px solid #e7e2dc;margin:24px 0\"><p>You can also enter this code in the Dream tab where you started:</p><p><strong data-dream-email-code=\"true\" style=\"font-family:monospace;font-size:28px;letter-spacing:4px\">{{ .Token }}</strong></p><p>Keep that tab open so your private onboarding answers stay in your browser. Your link and code can be used once. Do not share them. If you did not request this email, you can ignore it.</p>",
  "mailer_subjects_recovery": "Reset your password",
  "mailer_templates_recovery_content": "<h2>Reset your password</h2>\n\n<p>We received a request to reset your password. Follow the link below to choose a new one.</p>\n<p><a href=\"{{ .ConfirmationURL }}\">Reset password</a></p>\n\n<p>If you didn't request this, you can safely ignore this email.</p>",
  "mailer_subjects_magic_link": "Your Dream sign-in link and code",
  "mailer_templates_magic_link_content": "<h2>Your sign-in link</h2>\n\n<p>Follow the link below to sign in. This link expires shortly and can only be used once.</p>\n<p><a href=\"{{ .ConfirmationURL }}\">Sign in</a></p><hr style=\"border:0;border-top:1px solid #e7e2dc;margin:24px 0\"><p>You can also enter this code in the Dream tab where you started:</p><p><strong data-dream-email-code=\"true\" style=\"font-family:monospace;font-size:28px;letter-spacing:4px\">{{ .Token }}</strong></p><p>Keep that tab open so your private onboarding answers stay in your browser. Your link and code can be used once. Do not share them. If you did not request this email, you can ignore it.</p>",
  "mailer_subjects_email_change": "Confirm your new email address",
  "mailer_templates_email_change_content": "<h2>Confirm your new email address</h2>\n\n<p>Follow the link below to confirm {{ .NewEmail }} as your new email address.</p>\n<p><a href=\"{{ .ConfirmationURL }}\">Confirm new email address</a></p>\n\n<p>If you didn't request this change, you can safely ignore this email.</p>",
  "mailer_subjects_invite": "You've been invited",
  "mailer_templates_invite_content": "<h2>You've been invited</h2>\n\n<p>You've been invited to create an account. Follow the link below to accept.</p>\n<p><a href=\"{{ .ConfirmationURL }}\">Accept invitation</a></p>"
}
```
