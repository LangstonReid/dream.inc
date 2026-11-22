import type {AttendeeEmailLinkInput,AttendeeEmailLinkResult} from '@workspace/api-client-react';
import {requireSupabase} from './client';

export async function emailLinkSession(){
  const {data,error}=await requireSupabase().auth.getSession();
  if(error)throw error;
  return data.session;
}

export async function requestEmailLink(input:AttendeeEmailLinkInput,accessToken?:string):Promise<AttendeeEmailLinkResult>{
  const prefix=import.meta.env.BASE_URL.replace(/\/$/,'');
  const response=await fetch(`${prefix}/api/attendee-email-link`,{
    method:'POST',cache:'no-store',credentials:'same-origin',referrerPolicy:'no-referrer',
    headers:{'Content-Type':'application/json',...(accessToken?{Authorization:`Bearer ${accessToken}`}:{})},
    body:JSON.stringify(input),
  });
  const state=await response.json().catch(()=>null) as AttendeeEmailLinkResult|null;
  if(!state?.status)throw new Error('Could not connect to Dream.');
  return state;
}

export async function signOutEverywhere(){
  const session=await emailLinkSession();
  if(!session)throw new Error('Sign in again and try once more.');
  const result=await requestEmailLink({action:'sign-out-everywhere'},session.access_token);
  if(result.status!=='signed-out')throw new Error('Could not sign out everywhere. Try again.');
  // The server revoked refresh sessions. Clear only this browser's storage.
  const remaining=await emailLinkSession().catch(()=>null);
  if(remaining?.user.id===session.user.id)await requireSupabase().auth.signOut({scope:'local'});
}
