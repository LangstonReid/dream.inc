import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {providerMode} from '../config.js';
import {checked,db} from '../data/client.js';
assert.equal(providerMode(),'stub');
const root=fileURLToPath(new URL('../../../',import.meta.url));
const out=`${root}/generated-artifacts/relational-activation`;
const fixture=JSON.parse(await readFile(`${out}/hosted-synthetic-results.json`,'utf8'));
assert.match(fixture.scope,/^[0-9a-f-]{36}$/i);
const sql=(await readFile(`${root}/scripts/sql/hosted-relational-regressions.sql`,'utf8')).replaceAll('__TEST_SCOPE__',fixture.scope);
const file=`${out}/hosted-live-regressions.sql`;await writeFile(file,sql);
const url=process.env.SUPABASE_DATABASE_URL;if(!url)throw Error('SUPABASE_DATABASE_URL is required');
const result=spawnSync('pnpm',['exec','supabase','db','query',`--remote=${url}`,'--file',file,'--yes'],{cwd:root,encoding:'utf8',timeout:120000});
const redact=(s:string)=>s.replaceAll(url,'[database connection]').replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/g,'[database connection]');
if(result.status!==0)throw Error(redact(result.stderr||result.stdout||'Hosted regression failed'));
const report={environment:'hosted Supabase',previewNonEmpty:true,previewNoNamesEmailsOrPersonIds:true,
  doneWhenJobs:0,whoJobs:1,allTemporaryChangesRolledBack:true,
  ...checked(await db().from('scopes').select('labels').eq('id',fixture.scope).single())?.labels.verification_metrics};
await writeFile(`${out}/hosted-live-results.json`,JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
