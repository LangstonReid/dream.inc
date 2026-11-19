// Operator-only no-provider probe. Never starts a worker or requests the app.
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {hostedQuery} from './hosted-query.js';

const scope = 'abdea111-90e6-4cdf-871a-88ecd67d39b7';
const path = 'generated-artifacts/idle-worker-proof.json';

async function main() {
  const mode = process.argv[2];
  if (mode === 'start') {
    try {
      await readFile(path);
      throw Error('A proof manifest already exists. Use check; do not enqueue a duplicate.');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    const id = randomUUID();
    const rows = await hostedQuery(`
      insert into scoring_jobs(id,kind,entry_id,scope_id,reason,run_after)
      select '${id}','score_entry',null,s.id,'no-provider five-minute idle proof',
        now()+interval '5 minutes'
      from scopes s join real_event_trial t on t.scope_id=s.id
      where s.id='${scope}' and not s.matching_paused and t.closed_at is null
        and not exists(select 1 from scoring_jobs j where j.scope_id=s.id
          and j.status in ('queued','running'))
      returning id,scope_id,created_at,run_after,status,
        (select count(*) from ai_spend_ledger where scope_id='${scope}') ledger_rows_before,
        real_trial_committed('${scope}') committed_cents_before
    `, true);
    if (rows.length !== 1) throw Error('Scope guard rejected probe; no job was inserted.');
    await mkdir('generated-artifacts', {recursive:true});
    await writeFile(path, JSON.stringify({probe:rows[0]}, null, 2));
    console.log(JSON.stringify({probe:rows[0],note:'No application request or worker started. Wait past run_after before check.'},null,2));
    return;
  }
  if (mode !== 'check') throw Error('Use start or check.');
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  const id = manifest.probe.id;
  if (!/^[0-9a-f-]{36}$/.test(id)) throw Error('Invalid probe id.');
  const rows = await hostedQuery(`
    select j.id,j.scope_id,j.kind,j.entry_id,j.reason,j.status,j.attempts,j.error,
      j.created_at,j.run_after,now() observed_at,
      now()>=j.run_after as five_minutes_elapsed,
      (select count(*) from ai_spend_ledger where scope_id=j.scope_id) ledger_rows_after,
      real_trial_committed(j.scope_id) committed_cents_after
    from scoring_jobs j where j.id='${id}' and j.scope_id='${scope}'
  `);
  if (rows.length !== 1) throw Error('Probe missing; no data changed.');
  const result = rows[0];
  const passed = result.status === 'done' && result.five_minutes_elapsed === true
    && result.entry_id === null && Number(result.attempts) === 1 && !result.error
    && Number(result.ledger_rows_after) === Number(manifest.probe.ledger_rows_before)
    && Number(result.committed_cents_after) === Number(manifest.probe.committed_cents_before);
  await writeFile(path, JSON.stringify({...manifest,result,passed},null,2));
  console.log(JSON.stringify({...manifest,result,passed},null,2));
  if (!passed) process.exitCode=1;
}

main().catch(error=>{
  console.error(error instanceof Error ? error.message : 'Idle proof failed');
  process.exitCode=1;
});
