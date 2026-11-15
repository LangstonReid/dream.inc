// Explicit operator-only hosted synthetic check. Never run by the unit suite.
// All records are fictional, isolated in one labeled scope, then deactivated.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {PGlite} from '@electric-sql/pglite';
import {createFixture,scoreFixture} from '../data/synthetic-fixtures.js';
import {db,checked} from '../data/client.js';
import {providerMode} from '../config.js';
import {referenceData} from '../data/reference.js';

assert.equal(providerMode(),'stub','Hosted synthetic checks must never call paid AI');
const url=process.env.SUPABASE_DATABASE_URL;
if(!url)throw Error('SUPABASE_DATABASE_URL is required');
const root=fileURLToPath(new URL('../../../',import.meta.url));
const output=path.join(root,'generated-artifacts/relational-activation');
await mkdir(output,{recursive:true});
const redact=(s:string)=>s.replaceAll(url,'[database connection]').replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/g,'[database connection]');
let sequence=0;
async function query(sql:string,readOnly=false):Promise<Record<string,any>[]>{
  const file=path.join(output,`hosted-${++sequence}.sql`);
  await writeFile(file,sql);
  const result=spawnSync('pnpm',['exec','supabase','db','query',`--remote=${url}`,'--file',file,'--output','json',...(readOnly?['--read-only']:['--yes'])],
    {cwd:root,encoding:'utf8',maxBuffer:10_000_000,timeout:240000});
  if(result.status!==0)throw Error(`Hosted SQL failed: ${redact(result.stderr||result.stdout||'CLI failed').slice(-3000)}`);
  // CLI emits command tags (DO / INSERT / UPDATE) for writes, JSON for rows.
  const text=result.stdout.trim();
  return text.startsWith('{')?JSON.parse(text).rows:[];
}
function literal(value:unknown):string{
  if(value===null||value===undefined)return 'null';
  if(Array.isArray(value))return `array[${value.map(literal).join(',')}]::text[]`;
  if(typeof value==='number')return String(value);
  return `'${String(value).replaceAll("'","''")}'`;
}
const statements:string[]=[];
const {chips}=await referenceData();
const recorder={async query(sql:string,params:unknown[]=[]){
  if(sql==='select * from chip_tag_map')return {rows:chips};
  statements.push(sql.replace(/\$(\d+)\b/g,(_,i)=>literal(params[Number(i)-1]))+';');
  return {rows:[]};
}} as unknown as PGlite;

const fixture=await createFixture(recorder,300);
await writeFile(path.join(output,'hosted-active-fixture.json'),JSON.stringify({scope:fixture.scope,organization:fixture.org,people:fixture.people}));
await scoreFixture(recorder,fixture.scope);
statements.push(`update organizations set name='HOSTED SYNTHETIC CHECK · fictional, disposable' where id=${literal(fixture.org)};`);
statements.push(`update scopes set name='HOSTED SYNTHETIC CHECK · 300 fictional members' where id=${literal(fixture.scope)};`);
// Let the actual Express worker process one representative scoring job.
// Avoid scheduling 1,800 redundant fixture-wide recomputations.
statements.push(`update scoring_jobs set run_after=now()+interval '1 year' where scope_id=${literal(fixture.scope)} and status='queued';`);
statements.push(`update scoring_jobs set run_after=now() where id=(select j.id from scoring_jobs j join entries e on e.id=j.entry_id where j.scope_id=${literal(fixture.scope)} and e.side='dream' and j.status='queued' order by j.id limit 1);`);
process.stdout.write('Writing the isolated 300-person hosted stub fixture through the Supabase CLI.\n');
// Each small batch is atomic and stays within the hosted statement timeout.
const bulkScore=statements.find(sql=>sql.startsWith('insert into match_scores'))!;
const setup=statements.filter(sql=>!sql.startsWith('insert into match_scores')&&!sql.startsWith('select complete_onboarding')&&!sql.startsWith('select recompute_scope_pairs'));
const firstUpdate=setup.findIndex(sql=>sql.startsWith('update organizations'));
const data=setup.slice(0,firstUpdate),finalize=setup.slice(firstUpdate);
for(let i=0;i<data.length;i+=5){
  await query(`do $hosted_fixture$ begin\n${data.slice(i,i+5).join('\n')}\nend $hosted_fixture$;`);
}
// Completion and deferring redundant jobs are in the same transaction.
const completion=statements.filter(sql=>sql.startsWith('select complete_onboarding')).map(sql=>sql.replace(/^select /,'perform '));
await query(`do $complete_fixture$ begin\n${completion.join('\n')}\n${finalize.join('\n')}\nend $complete_fixture$;`);
for(let i=0;i<fixture.people.length;i+=12){
  const batch=fixture.people.slice(i,i+12).map(literal).join(',');
  await query(bulkScore.replace("and d.state='active'",`and d.state='active' and d.person_id=any(array[${batch}]::uuid[])`));
}
await query(`select recompute_scope_pairs(${literal(fixture.scope)})`);
const filter=`scope_id=${literal(fixture.scope)}`;
const counts=(await query(`select
  (select count(*)::int from scope_memberships where ${filter} and onboarding_completed_at is not null) people,
  (select count(*)::int from entries where ${filter} and side='dream') dreams,
  (select count(*)::int from entries where ${filter} and side='give') gives,
  (select count(*)::int from entry_versions v join entries e on e.id=v.entry_id where e.${filter}) versions,
  (select count(*)::int from entry_labels l join entry_versions v on v.id=l.entry_version_id join entries e on e.id=v.entry_id where e.${filter}) labels,
  (select count(*)::int from entry_embeddings b join entry_versions v on v.id=b.entry_version_id join entries e on e.id=v.entry_id where e.${filter}) embeddings,
  (select count(*)::int from pair_scores where ${filter}) pairs`,true))[0];
assert.equal(counts.people,300);assert.equal(counts.dreams,900);assert.equal(counts.gives,900);
assert.equal(counts.versions,1800);assert.equal(counts.labels,1800);assert.equal(counts.embeddings,3600);assert.ok(counts.pairs>0);
const dream=String(fixture.rows.find(r=>r.side==='dream')!.version);
async function explain(sql:string){
  const rows=await query(`explain (analyze,format json) ${sql}`,true);
  return Number(rows[0]['QUERY PLAN'][0]['Execution Time']);
}
const candidateMs=await explain(`select * from candidate_gives(${literal(dream)},15)`);
const organizerMs=await explain(`select * from pair_scores where ${filter} and status in ('new','seen') and headline_score>=50 order by headline_score desc limit 200`);
let processed=false;
for(let i=0;i<15;i++){
  const result=(await query(`select count(*)::int n from scoring_jobs where ${filter} and status='done'`,true))[0];
  if(result.n>0){processed=true;break;}
  await new Promise(r=>setTimeout(r,1000));
}
const report={environment:'hosted Supabase PostgreSQL via CLI',provider:'stub',scope:fixture.scope,organization:fixture.org,
  ...counts,candidateMs,organizerMs,workerProcessedSyntheticJob:processed,
  assertions:{counts:true,stageAUnder50ms:candidateMs<50,organizerUnder200ms:organizerMs<200,worker:processed}};
await writeFile(path.join(output,'hosted-synthetic-results.json'),JSON.stringify(report,null,2));
// Preserve immutable test history, but remove all fixture entries from matching.
await query(`do $retire_fixture$ begin
 update scoring_jobs set status='done',reason='synthetic fixture retired',locked_at=null,lease_token=null where ${filter} and status in ('queued','running');
 update entries set state='deleted' where ${filter};
 update match_scores set status='superseded' where ${filter};
 update pair_scores set status='withdrawn' where ${filter};
 update scopes set active=false where id=${literal(fixture.scope)};
 update scope_memberships set left_at=now() where ${filter};
 end $retire_fixture$;`);
process.stdout.write(JSON.stringify(report,null,2)+'\n');
assert.ok(candidateMs<50,`Hosted Stage A ${candidateMs}ms exceeds 50ms`);
assert.ok(organizerMs<200,`Hosted organizer ranking ${organizerMs}ms exceeds 200ms`);
assert.ok(processed,'Express worker did not process the synthetic job');
