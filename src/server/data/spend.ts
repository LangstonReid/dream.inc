import { checked,db,rpc } from './client.js';
export async function reserveSpend(scope:string,kind:'label'|'embed'|'score'|'why',model:string,cents:number) {
  return rpc<string>('reserve_spend',{p_scope:scope,p_kind:kind,p_model:model,p_cents:cents});
}
export async function recordSpend(scope:string,kind:string,model:string,tokensIn:number,tokensOut:number) {
  const s=checked(await db().from('scopes').select('organization_id').eq('id',scope).single());
  if(!s)throw new Error('Scope not found');
  // Monetary cost is charged conservatively by the immutable reservation.
  // This separate row records actual usage without counting money twice.
  checked(await db().from('ai_spend_ledger').insert({scope_id:scope,organization_id:s.organization_id,kind,model,
    tokens_in:tokensIn,tokens_out:tokensOut,cents:0,reservation:false}));
}
