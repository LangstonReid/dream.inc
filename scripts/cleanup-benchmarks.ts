import {readFile} from 'node:fs/promises';
import {hostedQuery} from './hosted-query.js';
if(!process.argv.includes('--confirm'))throw new Error('Destructive fixture cleanup requires --confirm. Only marker-proven synthetic fixtures are eligible.');
try{
  const counts="select (select count(*) from public.people)::int people,(select count(*) from public.entries)::int entries,(select count(*) from public.match_scores)::int match_scores,(select count(*) from public.pair_scores)::int pair_scores";
  const before=(await hostedQuery(counts))[0];
  const sql=await readFile(new URL('./sql/cleanup-benchmarks.sql',import.meta.url),'utf8');
  const preflight=sql.slice(0,sql.indexOf('create temporary table cleanup_before'));
  // Bounded transactions stay within hosted query timeouts. Every batch repeats
  // the full isolation preflight; interruption is resumable and never broadens it.
  for(const table of ['pair_scores','match_scores'] as const){
    for(;;){
      const [remaining]=await hostedQuery(`select count(*)::int n from public.${table} where scope_id in(
        select s.id from public.scopes s join public.organizations o on o.id=s.organization_id
        where o.name in('HOSTED SYNTHETIC CHECK · fictional, disposable','Disposable session verification'))`);
      if(!remaining.n)break;
      const trigger=table==='match_scores'?'alter table public.match_scores disable trigger retain_scores;':'';
      const restore=table==='match_scores'?'alter table public.match_scores enable trigger retain_scores;':'';
      const key=table==='pair_scores'?'ctid':'ctid';
      await hostedQuery(`${preflight}
        ${trigger}
        delete from public.${table} where ${key} in(select ${key} from public.${table}
          where scope_id in(select id from cleanup_scopes) limit 2000);
        ${restore}
        end $cleanup$;`,true);
      console.log(`Removed a bounded batch of synthetic ${table}.`);
    }
  }
  await hostedQuery(sql,true);
  const after=(await hostedQuery(counts))[0];
  console.log(JSON.stringify({before,after},null,2));
}catch(error){console.error(error instanceof Error?error.message:'Cleanup failed');process.exitCode=1;}
