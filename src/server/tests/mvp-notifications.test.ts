import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
import {dispatchNotifications,notificationSettings,type NotificationDependencies,type NotificationMail} from '../notifications.js';
import {introductionEmail,type IntroductionContext} from '../notification-templates.js';
import {handleNotificationWebhook,verifyNotificationWebhook} from '../notification-webhook.js';
import {notificationSenderConfigured} from '../notification-settings.js';
import type {Notice} from '../data/outbox.js';
import {tick} from '../jobs/worker.js';
import type {Job} from '../data/jobs.js';

test('a thrown notification failure cannot prevent the next scoring claim',async()=>{
  const order:string[]=[];
  const job:Job={id:'score',kind:'score_entry',entry_id:'entry',scope_id:'scope',attempts:1,lease_token:'lease'};
  let claims=0;
  const deps={
    claimJob:async()=>{order.push('claim');return ++claims===1?undefined:job;},
    processJob:async()=>{order.push('score');},
    finishJob:async()=>{order.push('finish');},
    dispatchNotifications:async()=>{order.push('notify');throw Error('offline transport failure');},
    logNotificationFailure:()=>{order.push('logged');},
  };
  assert.equal(await tick(deps),false);
  assert.equal(await tick(deps),true);
  assert.deepEqual(order,['claim','notify','logged','claim','score','finish','notify','logged']);
});

const context:IntroductionContext={
  host:'Morgan Wells',hostFirstName:'Morgan',reply_to:'host@example.invalid',to:'avery@example.invalid',
  reason:'Avery needs help starting a neighborhood garden, and Jordan offers practical advice on planning and organizing one.',
  matchId:'match',conversationId:'thread',
  a:{id:'a',first_name:'Avery',last_name:'Rivera',email:'avery@example.invalid'},
  b:{id:'b',first_name:'Jordan',last_name:'Chen',email:'jordan@example.invalid'},
};
const matchesUrl='https://dream.example.invalid/matches';
test('sender settings reuse the legacy configuration without a duplicate and reject untrusted origins',()=>{
  const keys=['NOTIFICATION_FROM','DREAM_NOTIFICATION_FROM','DREAM_APP_URL'] as const;
  const saved=keys.map(key=>[key,process.env[key]] as const);
  try{
    delete process.env.NOTIFICATION_FROM;
    process.env.DREAM_NOTIFICATION_FROM='legacy@dream.inc';
    process.env.DREAM_APP_URL='https://dream.example.invalid';
    assert.deepEqual(notificationSettings(),{from:'legacy@dream.inc',matchesUrl});
    assert.equal(notificationSenderConfigured(),true);
    process.env.NOTIFICATION_FROM='   ';
    assert.equal(notificationSettings().from,'legacy@dream.inc');
    process.env.NOTIFICATION_FROM='preferred@dream.inc';
    assert.equal(notificationSettings().from,'preferred@dream.inc');
    assert.equal(notificationSenderConfigured(),true);
    process.env.NOTIFICATION_FROM='other@example.invalid';
    assert.throws(()=>notificationSettings(),/verified dream.inc sender/);
    assert.equal(notificationSenderConfigured(),false);
    process.env.NOTIFICATION_FROM='preferred@dream.inc';
    process.env.DREAM_APP_URL='http://dream.example.invalid';
    assert.throws(()=>notificationSettings(),/HTTPS application origin/);
    delete process.env.DREAM_APP_URL;
    assert.throws(()=>notificationSettings(),/DREAM_APP_URL/);
    assert.equal(notificationSenderConfigured(),true);
    delete process.env.NOTIFICATION_FROM;delete process.env.DREAM_NOTIFICATION_FROM;
    assert.equal(notificationSenderConfigured(),false);
  }finally{
    for(const [key,value] of saved){if(value===undefined)delete process.env[key];else process.env[key]=value;}
  }
});
test('the three transactional templates have exact subjects and pre-consent privacy',()=>{
  const initial=introductionEmail('introduction','a',context,matchesUrl);
  const reminder=introductionEmail('reminder','a',context,matchesUrl);
  const introduced=introductionEmail('introduced','a',context,matchesUrl);
  assert.equal(initial.subject,'Morgan Wells thinks you two should talk');
  assert.equal(reminder.subject,'Still want to meet Jordan?');
  assert.equal(introduced.subject,"You're introduced: Avery and Jordan");
  for(const mail of [initial,reminder,introduced]){
    assert.doesNotMatch(mail.text,/Rivera|Chen|avery@|jordan@|Start a neighborhood garden/);
  }
  assert.match(reminder.html,/>View Matches<\/a>/);
  assert.match(initial.text,/Morgan thinks you and Jordan should talk\./);
  assert.match(initial.html,/href="https:\/\/dream\.example\.invalid\/matches\/match"[^>]*>See the introduction<\/a>/);
  assert.match(introduced.html,/href="https:\/\/dream\.example\.invalid\/messages\/thread"[^>]*>Open the conversation<\/a>/);
  for(const mail of [initial,introduced]){
    assert.equal([...mail.html.matchAll(/<a /g)].length,1);
    assert.ok(mail.text.includes(context.reason));
    assert.ok(mail.html.includes(context.reason));
    assert.equal([...mail.text.matchAll(/https:\/\//g)].length,1);
  }
  for(const mail of [initial,reminder,introduced]){
    assert.doesNotMatch(mail.text,/\u2014|\b(?:AI|algorithm|model|generated)\b|Powered by/i);
  }
  assert.throws(()=>introductionEmail('introduction','outsider',context,matchesUrl),/not a participant/);
  const unsafe={...context,reason:'Jordan Chen, jordan@example.invalid, https://example.invalid/private, +1 (202) 555-0100 can help Avery Rivera.'};
  assert.doesNotMatch(introductionEmail('introduction','a',unsafe,matchesUrl).text,/Chen|Rivera|jordan@|example.invalid\/private|555-0100/);
});

test('offline dispatcher isolates both transport and finish failures and reuses stable provider keys',async()=>{
  const notices:Notice[]=['one','two'].map(id=>({id,person_id:'a',match_id:'match',kind:'introduction',locked_at:'lease'}));
  const sent:NotificationMail[]=[],keys:string[]=[],finished:string[]=[];
  let failures=0;
  const deps:NotificationDependencies={
    discover:async()=>{},claim:async()=>notices,begin:async()=>true,context:async()=>context,recipient:async()=>null,
    settings:()=>({from:'notice@dream.inc',matchesUrl}),
    transport:async(mail,key)=>{sent.push(mail);keys.push(key);if(key.endsWith('one'))throw Error('offline');return 'mock-provider-id';},
    finish:async(n,status)=>{finished.push(`${n.id}:${status}`);if(n.id==='one')throw Error('offline database failure');},
    logFailure:()=>{failures++;},
  };
  await dispatchNotifications(deps);
  assert.equal(sent.length,2);
  assert.equal(sent[1].from,'"Morgan Wells" <notice@dream.inc>');
  assert.equal(sent[1].reply_to,'host@example.invalid');
  assert.deepEqual(finished,['one:failed','two:submitted']);
  assert.equal(failures,2);
  await dispatchNotifications(deps);
  assert.deepEqual(keys.slice(0,2),keys.slice(2));
});

test('Svix verification rejects tampering, stale signatures and parsed bodies; valid events require persistence',async()=>{
  const secret=`whsec_${Buffer.alloc(32,7).toString('base64')}`;
  const raw=JSON.stringify({type:'email.delivered',created_at:'2026-11-17T12:00:00Z',data:{email_id:'mock-provider'}});
  const timestamp=String(Math.floor(Date.now()/1000));
  const headers={'svix-id':'evt-test','svix-timestamp':timestamp,'svix-signature':`v1,${createHmac('sha256',Buffer.alloc(32,7)).update(`evt-test.${timestamp}.${raw}`).digest('base64')}`};
  assert.equal(verifyNotificationWebhook(raw,headers,secret),'evt-test');
  assert.throws(()=>verifyNotificationWebhook(`${raw} `,headers,secret),/Invalid/);
  assert.throws(()=>verifyNotificationWebhook(raw,headers,secret,Date.now()+600000),/Invalid/);
  assert.throws(()=>verifyNotificationWebhook(raw,{...headers,'svix-id':'other'},secret),/Invalid/);
  let code=0,recorded=0;
  const response={status(n:number){code=n;return this;},json:()=>{},setHeader:()=>{}};
  await handleNotificationWebhook({method:'POST',headers,body:raw},response,{secret,record:async()=>{recorded++;}});
  assert.equal(code,200);assert.equal(recorded,1);
  await handleNotificationWebhook({method:'POST',headers,body:JSON.parse(raw)},response,{secret,record:async()=>{recorded++;}});
  assert.equal(code,400);assert.equal(recorded,1);
  await handleNotificationWebhook({method:'POST',headers,body:raw},response,{secret,record:async()=>{throw Error('offline');}});
  assert.equal(code,503);
});

// One isolated PGlite lifecycle in this file, with serial assertions. No hosted
// connection, real transport, paid call or production inbox is used.
test('durable discovery, dedupe, leases, max-three retry and reordered webhook reconciliation',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,6);
    const [a,b]=[f.people[1],f.people[2]].sort();
    const d=f.rows.find(r=>r.person===a&&r.side==='dream')!;
    const g=f.rows.find(r=>r.person===b&&r.side==='give')!;
    const matchId=randomUUID();
    await db.query(`insert into matches(id,scope_id,person_a,person_b,matched_dream_version_id,matched_give_version_id,accepted_by_organizer_id)
      values($1,$2,$3,$4,$5,$6,$7)`,[matchId,f.scope,a,b,d.version,g.version,f.people[0]]);
    const count=async(sql:string,args:unknown[]=[])=>Number((await db.query<{n:number}>(`select count(*)::int n from ${sql}`,args)).rows[0].n);
    await db.query('select discover_introduction_notifications()');
    assert.equal(await count('notification_outbox'),0,'No initial mail before intro_text is ready');
    await db.query("update matches set intro_text='A shared interest in gardens' where id=$1",[matchId]);
    await db.query('select discover_introduction_notifications()');
    await db.query('select discover_introduction_notifications()');
    assert.equal(await count("notification_outbox where kind='introduction'"),2);
    const claim=async()=>(await db.query<Notice>('select * from claim_notifications()')).rows;
    const begin=async(n:Notice)=>(await db.query<{ok:boolean}>('select begin_notification($1,$2) ok',[n.id,n.locked_at])).rows[0].ok;
    const finish=async(n:Notice,status:string,provider:string|null=null)=>{await db.query('select finish_notification($1,$2,$3,$4,$5)',[n.id,n.locked_at,status,status==='failed'?'Offline test failure':null,provider]);};
    const firstClaim=await claim();
    assert.equal(firstClaim.length,2);
    assert.equal((await claim()).length,0,'Cannot claim an active send lease twice');
    let sends=0;
    let initialBatch=true;
    const durableDispatcher:NotificationDependencies={
      discover:async()=>{await db.query('select discover_introduction_notifications()');},
      claim:async()=>{if(initialBatch){initialBatch=false;return firstClaim;}return claim();},
      begin,context:async n=>({...context,a:{...context.a,id:a},b:{...context.b,id:b},
        to:n.person_id===a?'avery@example.invalid':'jordan@example.invalid'}),
      recipient:async()=>null,settings:()=>({from:'notice@dream.inc',matchesUrl}),
      transport:async(_mail,key)=>{sends++;return `mock-${key}`;},
      finish:async(n,status,_failure,provider)=>finish(n,status,provider??null),
      logFailure:()=>{assert.fail('Durable offline dispatcher unexpectedly failed');},
    };
    await dispatchNotifications(durableDispatcher);
    await dispatchNotifications(durableDispatcher);
    await db.query('select discover_introduction_notifications()');
    assert.equal((await claim()).length,0);
    for(const n of firstClaim)assert.equal(await begin(n),false,'Submitted mail cannot start again');
    assert.equal(sends,2,'Each match/type/person tuple only sent once');
    assert.equal(await count("message_log where status='submitted' and provider_id is not null"),2);
    await assert.rejects(db.query(`insert into message_log(outbox_id,match_id,email_type,person_id,status)
      values($1,$2,'introduction',$3,'sending')`,[firstClaim[0].id,matchId,firstClaim[0].person_id]),/duplicate key/);

    await db.query("update matches set accepted_at=now()-interval '71 hours' where id=$1",[matchId]);
    await db.query('select discover_introduction_notifications()');
    assert.equal(await count("notification_outbox where kind='reminder'"),0);
    await db.query("update matches set accepted_at=now()-interval '73 hours',accepted_by_a_at=now() where id=$1",[matchId]);
    await db.query('select discover_introduction_notifications()');
    await db.query('select discover_introduction_notifications()');
    assert.equal(await count("notification_outbox where kind='reminder' and person_id=$1",[b]),1);
    let reminder=(await claim())[0];
    for(let attempt=1;attempt<=3;attempt++){
      assert.equal(reminder.attempts,attempt);
      assert.equal(await begin(reminder),true);
      await finish(reminder,'failed');
      assert.equal((await claim()).length,0,'Retry uses backoff');
      await db.query("update notification_outbox set retry_at=now()-interval '1 minute' where id=$1",[reminder.id]);
      const next=await claim();
      if(attempt<3){assert.equal(next.length,1);reminder=next[0];}
      else assert.equal(next.length,0,'No fourth attempt');
    }
    await db.query('select discover_introduction_notifications()');
    assert.equal(await count("notification_outbox where kind='reminder'"),1,'Reminder remains once-only after exhaustion');
    await db.query('select discover_introduction_notifications()');
    assert.equal(await count("notification_outbox where kind='introduced'"),0,'A single yes cannot queue full contact mail');
    await db.query('update matches set accepted_by_b_at=now(),unlocked_at=now() where id=$1',[matchId]);
    await db.query('select discover_introduction_notifications()');
    const unlocked=await claim();assert.equal(unlocked.length,2);
    assert.ok(unlocked.every(n=>n.kind==='introduced'));
    for(const n of unlocked)assert.equal(await begin(n),true);
    const event=async(id:string,provider:string,type:string,at:string)=>{await db.query('select record_notification_event($1,$2,$3,$4)',[id,provider,type,at]);};
    const provider='mock-racing-provider';
    await event('evt-before-response',provider,'email.bounced','2026-11-17T12:01:00Z');
    await finish(unlocked[0],'submitted',provider);
    await event('evt-delivered-older',provider,'email.delivered','2026-11-17T12:00:00Z');
    await event('evt-before-response',provider,'email.bounced','2026-11-17T12:01:00Z');
    assert.equal(await count("message_log where provider_id=$1 and status='bounced'",[provider]),1);
    assert.equal(await count('notification_webhook_events'),2,'Duplicate webhook does not append twice');
    await finish(unlocked[1],'submitted','mock-delivered');
    await finish({...unlocked[1],locked_at:'2020-01-01T00:00:00Z'},'failed');
    assert.equal(await count("message_log where provider_id='mock-delivered' and status='submitted'"),1,'A stale completion cannot overwrite a completed send');
    await event('evt-delivery','mock-delivered','email.delivered','2026-11-17T12:00:00Z');
    assert.equal(await count("message_log where provider_id='mock-delivered' and status='delivered'"),1);
    await event('evt-later-bounce','mock-delivered','email.bounced','2026-11-17T12:02:00Z');
    assert.equal(await count("message_log where provider_id='mock-delivered' and status='bounced'"),1);

    // Another pending match, declined before discovery, queues nothing.
    const declinedId=randomUUID(),c=f.people[3];
    const [left,right]=[a,c].sort();
    const declinedDream=f.rows.find(r=>r.person===left&&r.side==='dream')!;
    const declinedGive=f.rows.find(r=>r.person===right&&r.side==='give')!;
    await db.query(`insert into matches(id,scope_id,person_a,person_b,matched_dream_version_id,matched_give_version_id,
      accepted_by_organizer_id,intro_text,declined_by_a_at,accepted_at)
      values($1,$2,$3,$4,$5,$6,$7,'A reason',now(),now()-interval '73 hours')`,
      [declinedId,f.scope,left,right,declinedDream.version,declinedGive.version,f.people[0]]);
    await db.query('select discover_introduction_notifications()');
    assert.equal(await count('notification_outbox where match_id=$1',[declinedId]),0,'A declined match never queues mail or reminders');
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from message_log'),/permission denied/);
    await assert.rejects(db.query('select discover_introduction_notifications()'),/permission denied/);
  }finally{await db.exec('reset role');await db.close();}
});
