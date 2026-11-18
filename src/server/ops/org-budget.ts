/** Operator SQL, not an HTTP action or an authorization to spend. */
export function budgetChangeSql(id:string,name:string,from:number,cents:number):string{
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ||!name.trim()||name.length>200||!Number.isInteger(from)||from<0||from>2147483647
    ||!Number.isInteger(cents)||cents<1||cents>2147483647)throw Error('Invalid organization or budget');
  // Hex also prevents a stored organization name containing a dollar-quote
  // delimiter from ending the surrounding DO body.
  const nameSql=`convert_from(decode('${Buffer.from(name,'utf8').toString('hex')}','hex'),'UTF8')`;
  return `do $budget$
    declare o organizations; committed numeric;
    begin
      select * into o from organizations where id='${id}'::uuid for update;
      if o.id is null or o.name<>${nameSql} or o.ai_budget_cents<>${from}
        then raise exception 'Organization or budget changed; nothing changed'; end if;
      if exists(select 1 from scopes where organization_id=o.id and labels ? 'fixture')
        then raise exception 'QA budget is not adjustable here'; end if;
      select coalesce(actual_cents+reserved_cents,0) into committed from matching_budget_totals where organization_id=o.id;
      if ${cents}<coalesce(committed,0) then raise exception 'Budget below committed liability'; end if;
      update organizations set ai_budget_cents=${cents} where id=o.id;
    end $budget$`;
}
