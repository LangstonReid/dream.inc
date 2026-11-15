import {spawnSync} from 'node:child_process';
const mode=process.argv[2]??'dry-run';
if(!['dry-run','push','baseline'].includes(mode))throw new Error('Use dry-run, push, or baseline');
const url=process.env.SUPABASE_DATABASE_URL;
if(!url)throw new Error('SUPABASE_DATABASE_URL is required');
const args=mode==='baseline'?['migration','repair','001','--status','applied']:['db','push','--include-seed',...(mode==='dry-run'?['--dry-run']:[])];
// The existing 001 capture migration was applied before CLI history existed.
// Run baseline once only on that existing project, never on an empty database.
// Mutations are explicit operator commands; --yes implements the user's
// authorization to apply this migration sequence in a noninteractive run.
const result=spawnSync('pnpm',['exec','supabase',...args,'--db-url',url,...(mode==='dry-run'?[]:['--yes'])],{cwd:new URL('../..',import.meta.url),encoding:'utf8'});
// CLI errors may echo the URI. Never forward them without redaction.
const redact=(s:string)=>s.replaceAll(url,'[database connection]').replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi,'[database connection]');
process.stdout.write(redact(result.stdout??''));
process.stderr.write(redact(result.stderr??''));
process.exitCode=result.status??1;
