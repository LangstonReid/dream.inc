# Live Supabase signup confirmation backup before Batch 7 branding

Project: `pxmldbfpxrcstyguedsh`. Saved 2026-11-22T21:59:44.191Z before updating the **Confirm signup** HTML. The existing subject is **Confirm your Dream email**. No SMTP or other Auth settings are included.

To restore only the confirmation body, paste the decoded HTML into **Authentication → Email Templates → Confirm signup**, or use the JSON below as the request body to `PATCH https://api.supabase.com/v1/projects/pxmldbfpxrcstyguedsh/config/auth`. Keep the subject and all other settings unchanged.

```json
{
  "mailer_templates_confirmation_content": "<h2>Confirm your email for Dream</h2>\n<p>Open Dream and press the button on the page to confirm your email.</p>\n<p><a href=\"{{ if and .RedirectTo (ne .RedirectTo .SiteURL) (ne .RedirectTo (printf \"%s/\" .SiteURL)) }}{{ .RedirectTo }}{{ else }}{{ .SiteURL }}/auth/callback{{ end }}#flow=signup&amp;type=signup&amp;token_hash={{ .TokenHash }}&amp;email={{ .Email | urlquery }}\">Confirm my email</a></p>\n<p>Or enter this code on Dream: <strong>{{ .Token }}</strong>.</p>\n<p>If you did not request this, you can ignore this email.</p>\n"
}
```
