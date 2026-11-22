import assert from 'node:assert/strict';
import type {SupabaseClient} from '@supabase/supabase-js';
import {accountDestination,accountServiceUnavailable,allowPasswordRecovery,authCallbackUrl,authMessage,clearPasswordRecovery,hasPasswordRecovery,normalizedEmail,pendingAuthIntent,pendingAuthNext,rememberAuthIntent,safeAuthNext} from '../src/lib/live/auth-flow';
import {captureAuthReturn,completeAuthReturn} from '../src/lib/live/auth-return';
import {newDraft,persistDraftForAuth,loadDraft} from '../src/lib/attendee/draft';

class MemoryStorage {
  data=new Map<string,string>();
  getItem(key:string){return this.data.get(key)??null;}
  setItem(key:string,value:string){this.data.set(key,String(value));}
  removeItem(key:string){this.data.delete(key);}
}
Object.defineProperty(globalThis,'localStorage',{value:new MemoryStorage(),configurable:true});
Object.defineProperty(globalThis,'sessionStorage',{value:new MemoryStorage(),configurable:true});
const next='/onboard?e=event-123&resume=1';
assert.equal(normalizedEmail('  Attendee.Name+test@Example.com  '),'attendee.name+test@example.com');
for(const path of ['/signin','/onboard','/i/real-invite','/auth/callback','/org/events/new','/profile']){
  assert.equal(accountServiceUnavailable(path,false,false),true,'Unconfigured real account pages must fail closed');
  assert.equal(accountServiceUnavailable(path,true,false),false);
  assert.equal(accountServiceUnavailable(path,false,true),false,'An explicitly labeled demo stays available');
}
for(const path of ['/','/privacy','/pricing'])assert.equal(accountServiceUnavailable(path,false,false),false);
for(const value of ['/org','/org/analytics','/org/events/new','/org/events/event-123?tab=people',next,'/matches','/profile','/i/example?welcome=1']){
  assert.equal(safeAuthNext(value),value);
}
for(const value of ['https://evil.invalid','//evil.invalid','/\\evil.invalid','/%2Fevil.invalid','/%5Cevil.invalid','/%252fevil.invalid','/org/../profile','/signin','/auth/callback','/admin','/org?next=https://evil.invalid','/onboard?e=a&e=b','/onboard?e=https://evil.invalid','/profile#access_token=secret','/\n/org']){
  assert.equal(safeAuthNext(value),null,value);
}
assert.equal(authCallbackUrl('https://app.invalid','/dream/',next),'https://app.invalid/dream/auth/callback?next=%2Fonboard%3Fe%3Devent-123%26resume%3D1');
assert.ok(authCallbackUrl('https://app.invalid','/',next,'recovery').endsWith('&flow=recovery'));
assert.ok(authCallbackUrl('https://app.invalid','/',null,'recovery',true).endsWith('?flow=recovery&intent=create'));
let cleaned='';
const input=captureAuthReturn(`https://app.invalid/signin?next=${encodeURIComponent(next)}#access_token=synthetic-access&refresh_token=synthetic-refresh&type=signup`,'/',value=>{cleaned=value;});
assert.equal(input?.kind,'tokens');
assert.equal(cleaned,`/auth/callback?next=${encodeURIComponent(next)}`);
assert.ok(!cleaned.includes('synthetic'));
assert.equal(captureAuthReturn('https://app.invalid/signin?mode=signup','/',()=>assert.fail()),null);
assert.equal(captureAuthReturn('https://app.invalid/i/example?code=not-auth','/',()=>assert.fail()),null);
assert.equal(captureAuthReturn('https://app.invalid/dream/auth/callback?code=synthetic-code','/dream/',value=>{cleaned=value;})?.kind,'code');
assert.equal(cleaned,'/dream/auth/callback');
assert.equal(captureAuthReturn('https://app.invalid/#error=access_denied&error_code=otp_expired','/',value=>{cleaned=value;})?.kind,'error');
assert.equal(cleaned,'/auth/callback');
assert.equal(captureAuthReturn('https://app.invalid/auth/callback?token_hash=synthetic-hash&type=recovery','/',()=>{})?.kind,'otp');
assert.equal(captureAuthReturn('https://app.invalid/auth/callback','/',()=>{})?.kind,'missing');

let verified=true,session=true,fail=false,calls=0,verifiedOtpType='';
const user={id:'test-user',email:'controlled@example.invalid',email_confirmed_at:'2026-01-01'};
const result=()=>({data:{session:session?{user:{...user,email_confirmed_at:verified?user.email_confirmed_at:undefined}}:null},error:fail?{code:'otp_expired'}:null});
const client={auth:{
  setSession:async()=>{calls++;return result();},
  exchangeCodeForSession:async()=>result(),
  verifyOtp:async(params:{type:string})=>{verifiedOtpType=params.type;return result();},
  getUser:async()=>assert.fail('A successful verification must not depend on a second provider read'),
}} as unknown as SupabaseClient;
assert.ok(input);
const completed=await completeAuthReturn(client,input);
assert.ok(completed);
assert.equal(completed.user.id,user.id);
assert.equal(input?.next,next,'The original invite destination survives the auth callback URL cleanup');
assert.equal(calls,1);
const signupCallback=captureAuthReturn(
  `https://live.dream.inc/auth/callback?token_hash=synthetic-signup-hash&type=signup&next=${encodeURIComponent(next)}`,
  '/',
  value=>{cleaned=value;},
);
assert.equal(signupCallback?.kind,'otp');
assert.equal(signupCallback?.next,next);
assert.ok(!cleaned.includes('synthetic-signup-hash'),'Confirmation credentials are removed before rendering');
const confirmedSignup=await completeAuthReturn(client,signupCallback);
assert.ok(confirmedSignup);
assert.equal(verifiedOtpType,'signup');
assert.equal(confirmedSignup.next,next);
assert.equal(accountDestination({capture:{ownedEventIds:[]},attendee:{accounts:{}}},user.id,confirmedSignup.next),next,
  'A verified signup returns to the exact invite onboarding step, not a generic account page');
const pkceCallback=captureAuthReturn(
  `https://live.dream.inc/auth/callback?code=synthetic-pkce-code&next=${encodeURIComponent(next)}`,
  '/',
  value=>{cleaned=value;},
);
assert.equal(pkceCallback?.kind,'code');
assert.equal(pkceCallback?.next,next,'PKCE sign-in callbacks preserve the original destination too');
const emailChange=captureAuthReturn('https://live.dream.inc/auth/callback?next=%2Fsettings#flow=email_change&type=email_change&token_hash=synthetic&email=new%2Btag%40example.com&current_email=old%40example.com','/',value=>{cleaned=value;});
assert.equal(emailChange?.email,'new+tag@example.com');
assert.equal(emailChange?.currentEmail,'old@example.com');
assert.equal(cleaned,'/auth/callback?next=%2Fsettings&flow=email_change');
assert.ok(emailChange);
session=false;
assert.equal(await completeAuthReturn(client,emailChange),null,'First half of a two-address confirmation is a success without a new session');
session=true;
const signin=captureAuthReturn('https://live.dream.inc/auth/callback?flow=signup#flow=signin&type=email&token_hash=synthetic','/',()=>{});
assert.equal(signin?.flow,'signin','The email template specifies the action even if the original request was signup');
verified=false;
await assert.rejects(completeAuthReturn(client,input),/confirmed/);
verified=true;session=false;
await assert.rejects(completeAuthReturn(client,input),/invalid|expired/);
session=true;fail=true;
await assert.rejects(completeAuthReturn(client,input));
assert.ok(!authMessage({code:'unknown',message:'sensitive-provider-details'}).includes('sensitive-provider-details'));
assert.match(authMessage({code:'email_address_not_authorized'}),/not available/);
assert.match(authMessage({code:'email_not_confirmed'}),/Confirm your email/);

rememberAuthIntent(' Controlled@Example.invalid ',next);
assert.equal(pendingAuthNext('controlled@example.invalid'),next);
assert.equal(pendingAuthNext('another@example.invalid'),null);
rememberAuthIntent('controlled@example.invalid',null);
assert.deepEqual(pendingAuthIntent('controlled@example.invalid'),{next:null},'A verified signup without a destination can still resume');
assert.equal(pendingAuthIntent('another@example.invalid'),null);
const validIntent=localStorage.getItem('dream-auth-intent-v1')!;
for(const at of ['not-a-time',null,Date.now()+60_000,Date.now()-49*3600e3]){
  localStorage.setItem('dream-auth-intent-v1',JSON.stringify({...JSON.parse(validIntent),at}));
  assert.equal(pendingAuthIntent('controlled@example.invalid'),null,'Malformed, future and expired signup intents must not auto-resume');
}
localStorage.setItem('dream-auth-intent-v1',validIntent);
allowPasswordRecovery(user.id);
assert.equal(hasPasswordRecovery(user.id),true);
assert.equal(hasPasswordRecovery('different-user'),false);
clearPasswordRecovery();
assert.equal(hasPasswordRecovery(user.id),false);
const draft=newDraft('event-123');
draft.typed=['one dream','another dream','third dream'];
assert.equal(persistDraftForAuth(draft),true);
assert.deepEqual(loadDraft('event-123')?.typed,draft.typed);
const realSet=localStorage.setItem.bind(localStorage);
localStorage.setItem=()=>{throw new Error('storage blocked');};
assert.equal(persistDraftForAuth({...draft,typed:['unsaved edit','another dream','third dream']}),false);
localStorage.setItem=realSet;
assert.deepEqual(loadDraft('event-123')?.typed,draft.typed);
const state={capture:{ownedEventIds:[] as string[]},attendee:{accounts:{[user.id]:{memberships:[] as unknown[]}}}};
assert.equal(accountDestination(state,user.id),'/org/events/new');
state.attendee.accounts[user.id].memberships.push({});
assert.equal(accountDestination(state,user.id),'/matches');
state.capture.ownedEventIds.push('event-123');
assert.equal(accountDestination(state,user.id),'/org');
assert.equal(accountDestination(state,user.id,next),next);
console.log('auth destinations, callback cleanup, confirmation, recovery and draft-preservation regressions passed');
