// Explicit operator command for the external Supabase database only.
import { readFile } from 'node:fs/promises';
import pg from 'pg';
const { Client } = pg;
const connectionString = process.env.SUPABASE_DATABASE_URL;
if (!connectionString) throw new Error('SUPABASE_DATABASE_URL is required');
const dbUrl = new URL(connectionString);
const project = new URL(process.env.SUPABASE_URL).hostname.split('.')[0];
if (!(dbUrl.username.endsWith(`.${project}`) || dbUrl.hostname.startsWith(`db.${project}.`))) {
  throw new Error('Database target does not match the configured Supabase project');
}
const cert = await fetch('https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt');
if (!cert.ok) throw new Error('Could not fetch the official Supabase CA');
const client = new Client({ connectionString, ssl: { ca: await cert.text(), rejectUnauthorized: true }, connectionTimeoutMillis: 15000 });
try {
  await client.connect();
  const existing = await client.query("select to_regclass('public.dream_profiles') as installed");
  if (existing.rows[0].installed) throw new Error('Initial capture schema already installed; refusing to reapply');
  await client.query(await readFile(new URL('../supabase/migrations/001_capture.sql', import.meta.url), 'utf8'));
  process.stdout.write('Dream capture schema installed with row-level security. No demo data imported.\n');
} catch (error) {
  process.stderr.write(`Supabase migration failed (${error.code ?? 'SETUP_ERROR'}). No credentials logged.\n`);
  process.exitCode = 1;
} finally {
  await client.end();
}
