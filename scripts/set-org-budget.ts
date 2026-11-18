// Operator-only CLI. Dry run by default; never releases spending liabilities.
import {hostedQuery} from './hosted-query.js';
import {budgetChangeSql} from '../src/server/ops/org-budget.js';

async function main(){
  const args=process.argv.slice(2),values=new Map<string,string>();
  let confirm=false;
  for(let i=0;i<args.length;i++){
    const key=args[i];
    if(key==='--confirm'){if(confirm)throw Error('Duplicate confirmation');confirm=true;continue;}
    if(!['--organization','--name','--from','--cents'].includes(key)||values.has(key)||!args[i+1]||args[i+1].startsWith('--'))
      throw Error('Use --organization UUID --name EXACT_NAME --from CURRENT_CENTS --cents NEW_CENTS [--confirm]');
    values.set(key,args[++i]);
  }
  const id=values.get('--organization')??'',name=values.get('--name')??'';
  const from=values.get('--from')??'',cents=values.get('--cents')??'';
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ||!name.trim()||name.length>200||!/^\d+$/.test(from)||!/^\d+$/.test(cents)
    ||!Number.isSafeInteger(Number(from))||!Number.isSafeInteger(Number(cents))
    ||Number(from)>2147483647||Number(cents)<1||Number(cents)>2147483647)
    throw Error('A valid organization UUID, exact name, current budget and positive integer cents are required');
  const literal=(s:string)=>`'${s.replaceAll("'","''")}'`;
  const verify=`select id,name,ai_budget_cents,
    coalesce((select actual_cents+reserved_cents from matching_budget_totals where organization_id=o.id),0) committed_cents
    from organizations o where id=${literal(id)}::uuid`;
  const current=(await hostedQuery(verify))[0];
  if(!current||current.name!==name||Number(current.ai_budget_cents)!==Number(from))
    throw Error('Organization identity or expected current budget does not match; nothing changed');
  const qa=(await hostedQuery(`select exists(select 1 from scopes where organization_id=${literal(id)}::uuid and labels ? 'fixture') is_qa`))[0];
  if(qa?.is_qa)throw Error('QA organizations require their existing bounded authorization controls');
  if(Number(cents)<Number(current.committed_cents))throw Error('Budget is below actual spend plus open reservations');
  console.log(JSON.stringify({dryRun:!confirm,organization:current,nextBudgetCents:Number(cents)}));
  if(!confirm)return;
  // Recheck under the same organization row lock used by reservation creation.
  await hostedQuery(budgetChangeSql(id,name,Number(from),Number(cents)),true);
  console.log(JSON.stringify({updated:(await hostedQuery(verify))[0]}));
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Budget update failed');process.exitCode=1;});
