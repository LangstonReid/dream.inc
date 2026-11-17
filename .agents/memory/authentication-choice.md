---
name: Authentication provider choice
description: Preserve Supabase accounts instead of applying the original Clerk migration requirement.
---
Keep Supabase authentication and the existing hosted database identity model.

**Why:** The user explicitly chose “Keep Supabase (recommended)” after being told that the original Clerk task conflicted with existing accounts, permissions, and the active signup work.

**How to apply:** Do not migrate this product to Clerk merely because an older brief requests it. Any future provider migration needs explicit approval and an account/data migration plan.
