import {writeFile} from 'node:fs/promises';
import {hostedQuery} from './hosted-query.js';
const scope='6a46bae6-f99c-4ae2-a6c2-3fece8e824d9';
const rows=await hostedQuery(`select
 (select count(*) from entries e cross join lateral candidate_gives(e.current_version_id,15) c
 where e.scope_id='${scope}' and e.side='dream' and e.state='active') candidates,
 (select coalesce(sum(n),0) from (select least(count(*),15) n from entries e
 cross join lateral candidate_gives(e.current_version_id,15) c
 where e.scope_id='${scope}' and e.side='dream' and e.state='active' group by e.id) t) top_k_candidates,
 (select coalesce(sum(cents),0) from ai_spend_ledger where organization_id='536a2929-8fc5-4d58-a0ab-147359fb69f6' and not reservation) actual_cents,
 (select coalesce(sum(l.cents),0) from ai_spend_ledger l left join ai_spend_resolutions r on r.reservation_id=l.id
 where l.organization_id='536a2929-8fc5-4d58-a0ab-147359fb69f6' and l.reservation and r.reservation_id is null) reserved_cents,
 now() captured_at`);
await writeFile(process.argv[2]??'generated-artifacts/cp-a-before.json',JSON.stringify(rows[0],null,2));
console.log(rows[0]);
