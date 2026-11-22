// Selectively deploy the approved A3 safeguards, without advancing D.
import {mkdtemp, mkdir, copyFile, writeFile, readdir, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {hostedQuery} from './hosted-query.js';

const target='pxmldbfpxrcstyguedsh';
const allowed=new Set(process.argv.includes('--cohabs-resident-recovery') ? ['20261122004200'] : process.argv.includes('--cohabs-pilot') ? ['20261122003900','20261122004000','20261122004100'] : process.argv.includes('--phase-8') ? ['20261119003800'] : process.argv.includes('--membership-confirmation') ? ['20261119003700'] : process.argv.includes('--real-trial') ? ['20261118003600'] : process.argv.includes('--launch-health') ? ['20261118003500'] : process.argv.includes('--private-match-rows') ? ['20261118003400'] : process.argv.includes('--private-reasons') ? ['20261118003300'] : process.argv.includes('--intro-cap') ? ['20261118003200'] : process.argv.includes('--phase-3') ? ['20261117002200','20261117002300','20261118003100'] : process.argv.includes('--corrective-caps') ? ['20261118003100'] : process.argv.includes('--free-correction') ? ['20261118003000'] : process.argv.includes('--phase-2') ? ['20261118002900'] : process.argv.includes('--phase-1')
  ? ['20261118002700','20261118002800']
  : ['20261117002400','20261117002500','20261117002600']);
async function main(){
  const connection=process.env.SUPABASE_DATABASE_URL;
  if(!connection)throw Error('Missing database configuration');
  const parsed=new URL(connection);
  if(!parsed.hostname.includes(target)&&!decodeURIComponent(parsed.username).includes(target)){
    throw Error('Database target does not match the approved Supabase project');
  }
  const applied=await hostedQuery('select version from supabase_migrations.schema_migrations order by version');
  const appliedVersions=new Set(applied.map(row=>String(row.version)));
  const dir=await mkdtemp(join(tmpdir(),'dream-a3-deploy-'));
  try{
    const migrations=join(dir,'supabase','migrations');
    await mkdir(migrations,{recursive:true});
    await writeFile(join(dir,'supabase','config.toml'),
      'project_id = "dream"\n[db]\nmajor_version = 15\n[db.seed]\nenabled = false\n');
    for(const name of await readdir('supabase/migrations')){
      const version=name.split('_')[0];
      if(name.endsWith('.sql')&&(appliedVersions.has(version)||allowed.has(version))){
        await copyFile(join('supabase/migrations',name),join(migrations,name));
      }
    }
    const execute=(confirm:boolean)=>{
      const result=spawnSync('pnpm',['exec','supabase','db','push','--workdir',dir,
        '--db-url',connection,...(process.argv.includes('--phase-3')?['--include-all']:[]),...(confirm?['--yes']:['--dry-run'])],
        {encoding:'utf8',timeout:180000,maxBuffer:2_000_000});
      const redact=(s:string)=>s.replaceAll(connection,'[database connection]')
        .replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi,'[database connection]');
      process.stdout.write(redact(result.stdout??''));
      process.stderr.write(redact(result.stderr??''));
      if(result.status!==0)throw Error('Selective migration command failed');
    };
    execute(false);
    if(process.argv.includes('--confirm'))execute(true);
    console.log(JSON.stringify(await hostedQuery(`select version from supabase_migrations.schema_migrations
      where version>='20261117002200' order by version`)));
    console.log(JSON.stringify(await hostedQuery(`select id,cap_cents,closed_at is not null as closed
      from qa_paid_passes where id='38efb545-d95c-4159-b6ee-d58bbc577ada'`)));
  }finally{await rm(dir,{recursive:true,force:true});}
}
main().catch(()=>{console.error('Selective deployment stopped; review the redacted CLI output.');process.exitCode=1;});
