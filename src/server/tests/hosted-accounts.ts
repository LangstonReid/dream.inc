// Explicit development-only verification. Creates two disposable, confirmed
// fictional users; never sends email or changes an existing account.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
const publicKey=process.env.SUPABASE_PUBLISHABLE_KEY??process.env.SUPABASE_ANON_KEY;
const domain=process.env.REPLIT_DEV_DOMAIN;
if(process.env.NODE_ENV==='production'||!domain||!url||!key||!publicKey)throw Error('Run only in a configured development workspace');
assert.equal(process.env.AI_PROVIDER??'stub','stub','Verification must not enable paid calls');
const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const users:string[]=[];
const sessions:{id:string;token:string}[]=[];
const eventId=`verification-${randomUUID()}`;
let createdEvent=false;
async function call(token:string,action:string,payload?:unknown){
  const response=await fetch(`https://${domain}/api/capture`,{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},
    body:JSON.stringify({action,payload}),
  });
  const body=await response.json() as {data:any;error?:string};
  return {status:response.status,body};
}
function ok(result:{error:unknown}){if(result.error)throw Error('Development verification setup failed');}
try{
  for(let i=0;i<2;i++){
    const email=`dream-verification-${randomUUID()}@synthetic.invalid`;
    const password=randomBytes(32).toString('base64url');
    const created=await admin.auth.admin.createUser({
      email,password,email_confirm:true,user_metadata:{firstName:'Fictional',lastName:`Verifier ${i+1}`},
    });
    ok(created);
    if(!created.data.user)throw Error('Could not create disposable verification identity');
    users.push(created.data.user.id);
    const client=createClient(url,publicKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const signed=await client.auth.signInWithPassword({email,password});
    ok(signed);
    if(!signed.data.session)throw Error('Could not sign in disposable verification identity');
    sessions.push({id:created.data.user.id,token:signed.data.session.access_token});
  }
  const [host,member]=sessions;
  const event={id:eventId,token:eventId,name:'Disposable session verification',active:true,
    host:'Fictional verification host',hostLine:'Isolated account persistence check',logoText:'TEST',accent:'#5B3FE3',
    kind:'Dinner',dateLabel:'Verification only',location:'Private test',strictness:60,attendeeLabel:'Members',
    giveCategories:['Advice'],dreamExamples:[],giveExamples:[],signups:[]};
  assert.equal((await call(host.token,'event',event)).status,200);
  createdEvent=true;
  for(const [i,session] of sessions.entries()){
    assert.equal((await call(session.token,'profile',{
      firstName:'Fictional',lastName:`Verifier ${i+1}`,notify:{newMatch:false,newMessage:false},activeEventId:eventId,
    })).status,200);
    assert.equal((await call(session.token,'membership',{
      eventId,mode:'typed',profile:{northStar:'Disposable approved profile',
        dreams:[1,2,3].map(n=>({id:`d${n}`,text:`Find a fictional collaborator for verification project ${n}`})),
        gives:[1,2,3].map(n=>({id:`g${n}`,text:`Offer fictional project planning feedback for verification ${n}`})),
      },
    })).status,200);
  }
  // Different access tokens and fresh HTTP reads, with no shared frontend state.
  const hostView=await call(host.token,'load'),memberView=await call(member.token,'load');
  assert.equal(hostView.status,200);assert.equal(memberView.status,200);
  assert.equal(hostView.body.data.members.filter((m:any)=>m.event_id===eventId).length,2);
  const own=memberView.body.data.members.filter((m:any)=>m.event_id===eventId);
  assert.equal(own.length,1);assert.equal(own[0].user_id,member.id);
  assert.equal(own[0].data.profile.dreams.length,3);assert.equal(own[0].data.profile.gives.length,3);
  assert.equal((await call(member.token,'event',{...event,name:'Unauthorized edit'})).status,403);
  assert.equal((await call(member.token,'admin')).status,403);
  assert.equal((await call(host.token,'event',{...event,name:'Persisted across sessions'})).status,200);
  assert.equal((await call(member.token,'load')).body.data.events.find((e:any)=>e.id===eventId).data.name,'Persisted across sessions');
  const report={environment:'development API and hosted Supabase',independentPasswordSignIns:2,
    approvedProfilesPersisted:true,organizerSawBothMembers:true,attendeeSawOnlyOwnProfile:true,
    organizerEditVisibleToOtherSession:true,ownershipTakeoverDenied:true,browserAdminDenied:true,
    originalBackgroundUploaded:false,paidCallsEnabled:false};
  const output=fileURLToPath(new URL('../../../generated-artifacts/account-sessions/',import.meta.url));
  await mkdir(output,{recursive:true});
  await writeFile(`${output}results.json`,JSON.stringify(report,null,2));
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
}finally{
  let cleanupFailed=false;
  if(createdEvent&&sessions[0]){
    const retired=await call(sessions[0].token,'event',{
      id:eventId,token:eventId,name:'Retired fictional verification',active:false,
    }).catch(()=>null);
    if(retired?.status!==200)cleanupFailed=true;
  }
  // Delete only the two identities created above, never existing accounts.
  for(const id of users){
    const removed=await admin.auth.admin.deleteUser(id).catch(()=>null);
    if(!removed||removed.error)cleanupFailed=true;
  }
  if(cleanupFailed)throw Error('Disposable verification cleanup needs attention');
}
