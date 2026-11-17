import { rpc } from './client.js';
export async function reserveSpend(scope:string,kind:'label'|'embed'|'score'|'why',model:string,cents:number) {
  return rpc<string>('reserve_spend',{p_scope:scope,p_kind:kind,p_model:model,p_cents:cents});
}
export async function recordSpend(reservation:string,tokensIn:number,tokensOut:number,cachedTokens=0) {
  return rpc<string>('settle_spend',{p_reservation:reservation,p_tokens_in:tokensIn,p_tokens_out:tokensOut,p_cached_tokens:cachedTokens});
}
export async function releaseSpend(reservation:string){
  return rpc<void>('release_spend',{p_reservation:reservation});
}
