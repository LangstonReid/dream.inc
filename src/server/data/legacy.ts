// Transitional transport only. This path is removed after the operator applies
// the timestamped migrations and enables DREAM_RELATIONAL_BACKEND.
import {createClient} from '@supabase/supabase-js';
import {checked} from './client.js';
import {accountSchema,eventSchema,membershipSchema} from './capture.js';
export function legacyClient(token:string) {
  const url=process.env.SUPABASE_URL;
  const key=process.env.SUPABASE_ANON_KEY??process.env.SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key)throw new Error('Supabase public configuration is required');
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:token?{Authorization:`Bearer ${token}`}:{}}});
}
export async function legacyRequest(action:string,payload:any,token:string) {
  const db=legacyClient(token);
  if(action==='invite')return checked(await db.rpc('dream_invite',{invite_key:String(payload)}));
  const {data,error}=await db.auth.getUser(token);
  if(error||!data.user)throw new Error('Sign in required');
  const user=data.user;
  if(!user.email_confirmed_at)throw new Error('Sign in required');
  if(action==='admin')throw new Error('Access denied');
  if(action==='load'){
    const [events,members,profile,prefs]=await Promise.all([
      db.from('dream_events').select('id,owner_id,data,active,token'),
      db.from('dream_memberships').select('user_id,event_id,data,first_name,last_name,email'),
      db.from('dream_profiles').select('data').eq('id',user.id).maybeSingle(),
      db.from('dream_preferences').select('data').eq('user_id',user.id).maybeSingle(),
    ]);
    for(const result of [events,members,profile,prefs])if(result.error)throw new Error(result.error.message);
    return {events:events.data??[],members:members.data??[],profile:profile.data?.data??{},preferences:prefs.data?.data??{}};
  }
  const json=JSON.stringify(payload);
  if(json.length>150000||json.includes('data:'))throw new Error('Invalid capture data');
  if(action==='profile')return checked(await db.from('dream_profiles').upsert({id:user.id,data:accountSchema.parse(payload),updated_at:new Date().toISOString()}));
  if(action==='preferences')return checked(await db.from('dream_preferences').upsert({user_id:user.id,data:payload,updated_at:new Date().toISOString()}));
  if(action==='event'){
    const event=eventSchema.parse(payload);
    return checked(await db.from('dream_events').upsert({id:event.id,owner_id:user.id,token:event.token,active:event.active,data:event,updated_at:new Date().toISOString()}));
  }
  if(action==='membership'){
    const member=membershipSchema.parse(payload);
    return checked(await db.rpc('dream_save_membership',{event_key:member.eventId,member_data:member}));
  }
  throw new Error('Matching infrastructure is not activated');
}
