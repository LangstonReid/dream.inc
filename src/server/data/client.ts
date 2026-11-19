import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { databaseConfig } from '../config.js';

let singleton:SupabaseClient|undefined;
export function db():SupabaseClient {
  if('window' in globalThis)throw new Error('Server data access must not run in a browser');
  if(!singleton){const {url,key}=databaseConfig();singleton=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});}
  return singleton;
}
export function checked<T>(result:{data:T;error:{message:string;code?:string}|null}):T {
  if(result.error){
    const error=new Error(result.error.message);
    const code='code' in result.error?result.error.code:undefined;
    if(typeof code==='string'&&/^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/.test(code))
      Object.assign(error,{code});
    throw error;
  }
  return result.data;
}
export async function rpc<T>(name:string,args:Record<string,unknown>={}):Promise<T> {
  return checked(await db().rpc(name,args)) as T;
}
export async function authenticate(token:string) {
  if(!token)throw new Error('Sign in required');
  const {data,error}=await db().auth.getUser(token);
  if(error||!data.user)throw new Error('Sign in required');
  return data.user;
}
export async function ensurePerson(user:{id:string;email?:string;user_metadata:Record<string,unknown>}) {
  return rpc<string>('ensure_person',{p_auth:user.id,p_email:user.email?.toLowerCase()??'',p_first:String(user.user_metadata.firstName??''),p_last:String(user.user_metadata.lastName??'')});
}
export async function requireMember(actor:string,scope:string,organizer=false):Promise<void> {
  const q=db().from('scope_memberships').select('role').eq('person_id',actor).eq('scope_id',scope).is('left_at',null);
  const row=checked(await q.maybeSingle());
  if(!row || (organizer&&!['organizer','host'].includes(row.role)))throw new Error('Access denied');
}
