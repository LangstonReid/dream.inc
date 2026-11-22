// Isolated PostgreSQL/WASM test harness. Never connects to the real Supabase
// project and never reads deployment credentials.
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite-pgvector';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

export async function testDatabase(options:{skipMigrations?:readonly string[]}={}){
  const db=new PGlite({extensions:{vector,pgcrypto}});
  await db.exec(`
    create schema auth;create schema extensions;
    create role anon;create role authenticated;create role service_role bypassrls;
    grant usage on schema public,auth,extensions to anon,authenticated,service_role;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,
      encrypted_password text,raw_app_meta_data jsonb,banned_until timestamptz,deleted_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function auth.role() returns text language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.role',true),''),'service_role')$$;
    grant execute on function auth.uid(),auth.role() to anon,authenticated,service_role;
  `);
  const dir=fileURLToPath(new URL('../../../supabase/migrations/',import.meta.url));
  for(const name of (await readdir(dir)).filter(n=>n.endsWith('.sql')&&!options.skipMigrations?.includes(n)).sort()){
    try {await db.exec(await readFile(`${dir}/${name}`,'utf8'));}
    catch(error){await db.close();throw new Error(`Migration ${name}: ${error instanceof Error?error.message:'failed'}`);}
  }
  await db.exec(await readFile(new URL('../../../supabase/seed.sql',import.meta.url),'utf8'));
  return db;
}
