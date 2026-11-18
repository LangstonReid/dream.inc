import type {PGlite} from '@electric-sql/pglite';
import {randomUUID} from 'node:crypto';
import {StubProvider} from '../ai/stub.js';
import {chipLabels,emptyLabels,fingerprint} from '../labeling/normalize.js';
import {CATEGORIES} from '../config.js';
import type {Chip,LabelRow,Slots} from '../labeling/types.js';

export async function createFixture(db:PGlite,count=300){
  const people=Array.from({length:count},()=>randomUUID()),scope=randomUUID(),org=randomUUID();
  await db.query(`insert into people(id,email,display_name) select id::uuid,id||'@synthetic.invalid','Synthetic member' from unnest($1::text[]) id`,[people]);
  await db.query('insert into organizations(id,owner_id,name) values($1,$2,$3)',[org,people[0],'Isolated test community']);
  await db.query("insert into scopes(id,organization_id,kind,name) values($1,$2,'organization','Synthetic scope')",[scope,org]);
  await db.query("insert into scope_memberships(scope_id,person_id,role) select $1,id::uuid,case when id=$3 then 'organizer' else 'attendee' end from unnest($2::text[]) id",[scope,people,people[0]]);
  const chips=(await db.query<Chip>('select * from chip_tag_map')).rows;
  const stub=new StubProvider();
  const rows:Record<string,unknown>[]=[];
  let seed=17;
  const rand=(n:number)=>{seed=(seed*1664525+1013904223)>>>0;return seed%n;};
  for(let i=0;i<count;i++)for(const side of ['dream','give'] as const)for(let pos=1;pos<=3;pos++){
    const category=CATEGORIES[rand(CATEGORIES.length)];
    const slots:Slots={what:{value:category,source:'chip'},who:{value:'Founder',source:'chip'}};
    const labels={...emptyLabels(),...chipLabels(category,slots,chips),proof_strength:2} as LabelRow;
    labels.matching_fingerprint=fingerprint(labels);
    const text=`${category} support for founders`;
    const embedding=(await stub.embed([text]))[0];
    rows.push({id:randomUUID(),version:randomUUID(),person:people[i],side,position:pos,scope,slots,labels,text,embedding:JSON.stringify(embedding),template:category});
  }
  for(let i=0;i<rows.length;i+=100){
    const batch=JSON.stringify(rows.slice(i,i+100));
    await db.query(`insert into entries(id,person_id,scope_id,side,position)
      select (x->>'id')::uuid,(x->>'person')::uuid,(x->>'scope')::uuid,x->>'side',(x->>'position')::smallint from jsonb_array_elements($1) x`,[batch]);
    await db.query(`insert into entry_versions(id,entry_id,raw_text,accepted_text,slots,template_id,content_hash)
      select (x->>'version')::uuid,(x->>'id')::uuid,x->>'text',x->>'text',x->'slots',x->>'template',
        encode(extensions.digest(convert_to(jsonb_build_object('accepted_text',x->>'text','slots',x->'slots')::text,'UTF8'),'sha256'),'hex')
      from jsonb_array_elements($1) x`,[batch]);
    await db.query(`insert into entry_labels select (jsonb_populate_record(null::entry_labels,
      (x->'labels')||jsonb_build_object('entry_version_id',x->>'version','created_at',now()))).*
      from jsonb_array_elements($1) x`,[batch]);
    await db.query(`insert into entry_embeddings(entry_version_id,kind,embedding,embedding_space)
      select (x->>'version')::uuid,k,(x->>'embedding')::extensions.vector,'stub-bow-v1' from jsonb_array_elements($1) x cross join unnest(array['full','counterpart']) k`,[batch]);
    await db.query(`update entries e set current_version_id=(x->>'version')::uuid from jsonb_array_elements($1) x where e.id=(x->>'id')::uuid`,[batch]);
  }
  for(const person of people)await db.query('select complete_onboarding($1,$2)',[person,scope]);
  return {people,scope,org,rows};
}
export async function scoreFixture(db:PGlite,scope:string){
  // SQL batch is equivalent to Stage A persistence + deterministic Stage B.
  // Production uses the same RPCs through Supabase, not this local harness.
  await db.query(`insert into match_scores(scope_id,dream_version_id,give_version_id,prescore,prescore_parts,llm_score,dims,reason,scorer_version)
    select $1,d.current_version_id,c.give_version_id,c.prescore,c.parts,c.prescore,
      jsonb_build_object('direct',c.prescore/10.0,'indirect',c.prescore/10.0,'velocity',c.prescore/10.0,'context',c.prescore/10.0,'actionability',c.prescore/10.0),'stub',1
    from entries d cross join lateral candidate_gives(d.current_version_id,15) c
    where d.scope_id=$1 and d.side='dream' and d.state='active'
    on conflict do nothing`,[scope]);
  await db.query('select recompute_scope_pairs($1)',[scope]);
}
