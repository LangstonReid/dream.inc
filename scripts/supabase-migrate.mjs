// Kept only to prevent accidental use of the former ad-hoc SQL installer.
throw new Error('Use pnpm db:baseline once for the existing capture database, then pnpm db:plan and pnpm db:push. All schema changes now use Supabase CLI migrations.');
