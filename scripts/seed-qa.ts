import {createHash} from 'node:crypto';
import {hostedQuery} from './hosted-query.js';
import {qaPeople} from './qa-data.js';
import {providerMode} from '../src/server/config.js';
import {saveEntry,completeOnboarding} from '../src/server/data/entries.js';
import {checked,db} from '../src/server/data/client.js';

export function qaId(name:string){
  const hex=createHash('sha256').update(`dream-qa-v1:${name}`).digest('hex');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`;
}
async function main(){
  if(!process.argv.includes('--confirm'))throw new Error('QA seed writes fictional data. Add --confirm.');
  if(providerMode()!=='stub')throw new Error('QA seed requires AI_PROVIDER=stub; no paid calls are permitted.');
  const org=qaId('org'),event=qaId('event'),scope=qaId('scope'),owner=qaId(qaPeople[0].email);
  const ids=qaPeople.map(p=>qaId(p.email));
  const existing=checked(await db().from('people').select('id,email,auth_user_id').in('id',ids))??[];
  if(existing.some(p=>p.auth_user_id||!qaPeople.some(q=>q.email===p.email&&qaId(q.email)===p.id)))throw new Error('QA identity collision; no data changed');
  const existingOrg=checked(await db().from('organizations').select('name,owner_id').eq('id',org).maybeSingle());
  if(existingOrg&&(existingOrg.name!=='Dream QA'||existingOrg.owner_id!==owner))throw new Error('QA organization collision');
  // Shell-free identifiers and literals originate only from the checked fixture.
  await hostedQuery(`do $qa$ begin
    insert into public.people(id,email,first_name,last_name,display_name)
    values ${qaPeople.map(p=>`('${qaId(p.email)}','${p.email}','${p.name}','${p.last}','${p.name} ${p.last}')`).join(',')}
    on conflict(id) do nothing;
    insert into public.organizations(id,owner_id,name,ai_budget_cents) values('${org}','${owner}','Dream QA',300)
      on conflict(id) do nothing;
    insert into public.events(id,legacy_id,organization_id,owner_id,token,name,presentation)
      values('${event}','dream-qa-event','${org}','${owner}','dream-qa-internal','Dream QA connections',
        '{"id":"dream-qa-event","name":"Dream QA connections","token":"dream-qa-internal","active":true}')
      on conflict(id) do nothing;
    insert into public.scopes(id,kind,organization_id,event_id,name,labels)
      values('${scope}','event','${org}','${event}','Dream QA connections','{"fixture":"dream-qa-v1"}')
      on conflict(id) do nothing;
    if not exists(select 1 from public.scopes where id='${scope}' and labels->>'fixture'='dream-qa-v1'
      and organization_id='${org}' and event_id='${event}') then raise exception 'QA scope collision'; end if;
    insert into public.scope_memberships(scope_id,person_id,role)
      select '${scope}',id,case when id='${owner}' then 'organizer' else 'attendee' end
      from public.people where id=any(array[${ids.map(id=>`'${id}'`).join(',')}]::uuid[])
      on conflict(scope_id,person_id) do nothing;
  end $qa$;`,true);
  for(const person of qaPeople){
    const id=qaId(person.email);
    for(const entry of person.entries){
      await saveEntry(id,scope,entry.side,entry.position,{
        what:{value:entry.text,source:'typed'},
        who:{value:entry.who,source:'typed'},
        self:{value:entry.self,source:'typed'},
        proof:{value:entry.proof,source:'typed'},
      },'legacy',entry.text,entry.text,entry.category);
    }
    await completeOnboarding(id,scope);
    console.log(`Onboarded fictional QA member ${person.email.split('@')[0]}.`);
  }
  console.log(JSON.stringify({organization:'Dream QA',ai_budget_cents:300,event:'dream-qa-event',scope,
    people:qaPeople.length,entries:qaPeople.length*6,categories:17,provider:providerMode()},null,2));
}
main().catch(error=>{console.error(error instanceof Error?error.message:'QA seeding failed');process.exitCode=1;});
