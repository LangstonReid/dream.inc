import {createClient} from '@supabase/supabase-js';
import {databaseConfig} from '../config.js';
import {checked,db} from './client.js';

export type EmailAuthSession={access_token:string;refresh_token:string};
const client=(url:string,key:string)=>createClient(url,key,{
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  global:{fetch:(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(12_000)})},
});
const admin=()=>{
  const {url,key}=databaseConfig();
  return client(url,key).auth.admin;
};

export async function endEmailAuthSession(token:string,scope:'global'|'local'){
  const result=await admin().signOut(token,scope);
  if(result.error)throw result.error;
}

export async function mintEmailAuthSession(grant:{email:string;authUserId:string}):Promise<EmailAuthSession>{
  const {url}=databaseConfig();
  const key=process.env.SUPABASE_PUBLISHABLE_KEY;
  if(!key)throw new Error('Public account configuration unavailable');
  // Admin recovery generation is a no-send operation for an existing account.
  // Never use signup/invite, or follow the provider action URL.
  const ticket=await admin().generateLink({type:'recovery',email:grant.email});
  if(ticket.error||ticket.data.user?.id!==grant.authUserId||!ticket.data.properties?.hashed_token)throw new Error('Account unavailable');
  const result=await client(url,key).auth.verifyOtp({type:'recovery',token_hash:ticket.data.properties.hashed_token});
  const session=result.data.session;
  if(result.error||!session)throw new Error('Could not open account');
  if(session.user.id!==grant.authUserId){
    await endEmailAuthSession(session.access_token,'local').catch(()=>undefined);
    throw new Error('Account changed');
  }
  return {access_token:session.access_token,refresh_token:session.refresh_token};
}

export async function emailConversationForMatch(matchId:string):Promise<string|null>{
  return checked(await db().from('conversations').select('id').eq('match_id',matchId).maybeSingle())?.id??null;
}
