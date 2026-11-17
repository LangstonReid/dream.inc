export const OPENAI_MAX_ATTEMPTS=5;
export const OPENAI_RETRY_REVISION='openai-retry-v2-20261117';
export async function sleepForRetry(ms:number):Promise<void> {
  // Node clamps overflowing setTimeout values to one millisecond. Chunk long
  // Retry-After waits instead of accidentally retrying immediately.
  while(ms>0){const chunk=Math.min(ms,2_147_483_647);await new Promise<void>(resolve=>setTimeout(resolve,chunk));ms-=chunk;}
}
export class ProviderRetryError extends Error {
  readonly retryAfterMs:number;
  constructor(delayMs=600_000){
    super('Provider temporarily unavailable; deferred retry required');this.name='ProviderRetryError';
    this.retryAfterMs=Math.max(600_000,delayMs);
  }
}
export function retryDelay(attempt:number,retryAfter:string|null,now=Date.now()):number {
  const seconds=retryAfter?.trim();
  const parsed=seconds&&/^\d+(?:\.\d+)?$/.test(seconds)?Number(seconds)*1000:
    seconds?Date.parse(seconds)-now:0;
  return Math.max(2000*2**attempt,Number.isFinite(parsed)?Number(parsed):0);
}
// Project the response body, rather than trying to blacklist arbitrary provider
// prose: messages, headers, IDs and unknown fields can contain attendee data.
export function sanitized429Body(body:unknown) {
  const error=body&&typeof body==='object'?'error' in body?(body as {error:unknown}).error:null:null;
  const fields=error&&typeof error==='object'?error as Record<string,unknown>:{};
  const allowed=new Set(['insufficient_quota','rate_limit_exceeded','tokens','requests',
    'rate_limit_error','insufficient_quota_error']);
  const safe=(value:unknown)=>typeof value==='string'&&allowed.has(value)?value:'[redacted]';
  const category=fields.code==='insufficient_quota'||fields.type==='insufficient_quota'?'quota':
    fields.code==='rate_limit_exceeded'||fields.type==='rate_limit_error'?'rate':'unknown';
  return {category,error:{code:safe(fields.code),type:safe(fields.type),message:'[redacted]'}};
}
// Shared by ALL client instances in this process. Separate OS processes need
// deployment-level single-worker coordination; this is not a distributed lock.
let active=0;
const waiters:Array<()=>void>=[];
export async function openAISlot<T>(operation:()=>Promise<T>):Promise<T> {
  await new Promise<void>(resolve=>{
    if(active<3){active++;resolve();}else waiters.push(resolve);
  });
  try{return await operation();}
  finally{const next=waiters.shift();if(next)next();else active--;}
}
