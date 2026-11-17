import {hostedQuery} from './hosted-query.js';
async function main(){
  if(!process.argv.includes('--confirm'))throw new Error('QA removal is permanent. Add --confirm.');
  await hostedQuery(`do $qa$
  declare org uuid; archive_owner uuid; p uuid; keep_audit boolean;
  begin
    if (select count(*) from organizations where name='Dream QA')>1 then raise exception 'Ambiguous QA organization'; end if;
    select id into org from organizations where name='Dream QA' for update;
    if org is null then return; end if;
    create temporary table qa_scopes on commit drop as select id from scopes where organization_id=org;
    create temporary table qa_people on commit drop as
      select distinct person_id id from scope_memberships where scope_id in(select id from qa_scopes);
    if exists(select 1 from people where id in(select id from qa_people)
        and (email not like '%@qa.dream.inc' or auth_user_id is not null))
      or exists(select 1 from scope_memberships where person_id in(select id from qa_people)
        and scope_id not in(select id from qa_scopes))
      or exists(select 1 from scopes where organization_id=org and labels->>'fixture' is distinct from 'dream-qa-v1')
      or exists(select 1 from entries where scope_id in(select id from qa_scopes) and person_id not in(select id from qa_people))
      or exists(select 1 from entries where person_id in(select id from qa_people) and scope_id not in(select id from qa_scopes))
      then raise exception 'QA isolation could not be proven; nothing removed'; end if;
    select exists(select 1 from matches where scope_id in(select id from qa_scopes))
      or exists(select 1 from ai_spend_ledger where organization_id=org) into keep_audit;
    insert into people(email) values('qa-retired-owner-'||org::text||'@deleted.invalid') returning id into archive_owner;
    update organizations set owner_id=archive_owner where id=org;
    update events set owner_id=archive_owner where organization_id=org;
    for p in select id from qa_people loop
      perform dream_private.erase_person_history(p);
      update people set email=id::text||'@deleted.invalid',first_name='',last_name='',display_name='',
        phone=null,account_settings='{}',preferences='{}' where id=p;
    end loop;
    delete from pair_scores where scope_id in(select id from qa_scopes);
    delete from scoring_jobs where scope_id in(select id from qa_scopes);
    delete from people p where id in(select id from qa_people)
      and not exists(select 1 from matches m where p.id in(m.person_a,m.person_b,m.blocked_by,m.accepted_by_organizer_id));
    if keep_audit then
      update scopes set active=false where organization_id=org;
      update events set active=false where organization_id=org;
    else
      delete from scopes where organization_id=org;
      delete from events where organization_id=org;
      delete from organizations where id=org;
      delete from people where id=archive_owner;
    end if;
  end $qa$;`,true);
  console.log('Removed Dream QA member data. Any financial ledger and anonymized matches were retained in an inactive QA community.');
}
main().catch(error=>{console.error(error instanceof Error?error.message:'QA removal failed');process.exitCode=1;});
