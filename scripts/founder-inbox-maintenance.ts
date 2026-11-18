// Owner-authorized Phase 4 fixture email mapping. Never creates auth sessions.
import {hostedQuery} from './hosted-query.js';
import {db,checked} from '../src/server/data/client.js';
const scope='23340cda-344b-46b5-a6c4-f07a28b33dac';
const ids=['3ba1f331-a22b-4db8-a03a-698ed9f7ffcd','ed142f64-741c-4d61-ac9c-9bdbb0d1486d'];
async function main(){
 const emails=[process.env.QA_INBOX_A,process.env.QA_INBOX_B].map(s=>s?.trim().toLowerCase());
 if(emails.some(e=>!e||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))||emails[0]===emails[1])throw Error('Two distinct valid QA inbox secrets required');
 const pair=checked(await db().from('pair_scores').select('headline_score,reciprocal,status')
  .eq('scope_id',scope).eq('person_a',ids[0]).eq('person_b',ids[1]).single());
 if(!pair?.reciprocal||pair.headline_score<75||!['new','seen'].includes(pair.status))throw Error('Selected pair is not an undecided reciprocal 75+');
 const people=checked(await db().from('people').select('id,email,auth_user_id').in('id',ids))??[];
 const collisions=checked(await db().from('people').select('id').in('email',emails as string[]).not('id','in',`(${ids.join(',')})`))??[];
 if(collisions.length)throw Error('QA inbox already belongs to another person; no identity merged or overwritten');
 if(people.length!==2||people.some(p=>p.auth_user_id))throw Error('Selected fixture identity already linked; stop for review');
 console.log(JSON.stringify({pair:'Owen Hart + Amara Okafor',...pair,inboxesDistinct:true,collision:false,
  alreadyMapped:people.every(p=>p.email===emails[ids.indexOf(p.id)])}));
 if(!process.argv.includes('--apply'))return;
 if(!process.argv.includes('--confirm-founder-only'))throw Error('Explicit Founder-only confirmation required');
 // Values are validated and quoted, never printed. One atomic bounded DML block.
 const q=(s:string)=>`'${s.replaceAll("'","''")}'`;
 const sql=`do $maintenance$ begin
  if not exists(select 1 from scopes where id='${scope}' and matching_paused and labels->>'fixture'='founder-dinner-v1')
   then raise exception 'Paused Founder fixture required'; end if;
  if (select count(*) from scope_memberships where scope_id='${scope}' and person_id in ('${ids[0]}','${ids[1]}'))<>2
   then raise exception 'Fixture membership mismatch'; end if;
  if exists(select 1 from people where id in ('${ids[0]}','${ids[1]}') and auth_user_id is not null)
   then raise exception 'Identity linked concurrently'; end if;
  update people set email=case id when '${ids[0]}' then ${q(emails[0]!)} else ${q(emails[1]!)} end
   where id in ('${ids[0]}','${ids[1]}');
 end $maintenance$;`;
 await hostedQuery(sql,true);
 console.log('Mapped the two fixture people to QA_INBOX_A and QA_INBOX_B; no auth users or sessions created.');
}
main().catch(e=>{
 let message=e instanceof Error?e.message:'Unknown maintenance failure';
 for(const value of [process.env.QA_INBOX_A,process.env.QA_INBOX_B,process.env.SUPABASE_DATABASE_URL])
  if(value)message=message.replaceAll(value,'[redacted]');
 console.error(`Founder inbox mapping stopped: ${message}`);process.exitCode=1;
});
