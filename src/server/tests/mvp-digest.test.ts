import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
import {createDryRunDigestSchedule,digestSchedulePolicy,dryRunOrganizerDigests,dispatchOrganizerDigests,organizerDigestMail,type DigestDependencies} from '../organizer-digests.js';
import type {DigestDraft,DigestJob,DigestConfigurationIssue} from '../data/organizer-digests.js';
import {notificationSenderConfigured} from '../notification-settings.js';
import {tick} from '../jobs/worker.js';
import type {Job} from '../data/jobs.js';

const settings=()=>({from:'notice@dream.inc',matchesUrl:'https://dream.example.invalid/matches'});
test('enabled schedule is hard-wired dry-run only, throttled, and dedupes organizer/event/local date',async()=>{
  assert.deepEqual(digestSchedulePolicy(),{enabled:true,mode:'dry-run',externalDeliveryEnabled:false,pollIntervalMs:30000});
  await assert.rejects(dispatchOrganizerDigests(undefined as unknown as DigestDependencies),/delivery is disabled/);
  let now=Date.parse('2026-03-08T13:00:00Z'),previews=0,logs=0;
  const schedule=createDryRunDigestSchedule({
    now:()=>now,
    preview:async at=>{previews++;return {mode:'dry-run',externalDeliveryEnabled:false,at,issues:[],
      drafts:[{eventId:'event',organizerId:'organizer',localDate:'2026-03-08',dueAt:at,timezone:'America/New_York',pairCount:1,subject:'1 new matches in Offline fixture',text:'Offline fixture'}]};},
    log:summary=>{logs++;assert.equal(summary.mode,'dry-run');},
  });
  await schedule();await schedule();
  assert.equal(previews,1);assert.equal(logs,1);
  now+=30000;await schedule();
  assert.equal(previews,2);assert.equal(logs,1,'No repeated same-day draft log');
});
test('digest runs after scoring and transactional mail, and a thrown digest error cannot stop the next scoring claim',async()=>{
  const order:string[]=[];
  const job:Job={id:'offline-job',kind:'score_entry',entry_id:'entry',scope_id:'scope',attempts:1,lease_token:'lease'};
  const deps={
    digestsEnabled:()=>true,
    claimJob:async()=>{order.push('claim');return job;},processJob:async()=>{order.push('score');},
    finishJob:async()=>{order.push('finish');},dispatchNotifications:async()=>{order.push('transactional');throw Error('offline');},
    dispatchDigests:async()=>{order.push('digest');throw Error('offline');},logNotificationFailure:()=>{order.push('log');},
  };
  await tick(deps);await tick(deps);
  assert.deepEqual(order,['claim','score','finish','transactional','log','digest','log','claim','score','finish','transactional','log','digest','log']);
});
test('email availability uses the same validated preferred sender and supports the existing legacy key',()=>{
  const preferred=process.env.NOTIFICATION_FROM,legacy=process.env.DREAM_NOTIFICATION_FROM;
  try{
    process.env.NOTIFICATION_FROM='preferred@dream.inc';delete process.env.DREAM_NOTIFICATION_FROM;
    assert.equal(notificationSenderConfigured(),true);
    process.env.NOTIFICATION_FROM='foreign@example.invalid';assert.equal(notificationSenderConfigured(),false);
    delete process.env.NOTIFICATION_FROM;process.env.DREAM_NOTIFICATION_FROM='legacy@dream.inc';
    assert.equal(notificationSenderConfigured(),true);
    delete process.env.DREAM_NOTIFICATION_FROM;assert.equal(notificationSenderConfigured(),false);
  }finally{
    if(preferred===undefined)delete process.env.NOTIFICATION_FROM;else process.env.NOTIFICATION_FROM=preferred;
    if(legacy===undefined)delete process.env.DREAM_NOTIFICATION_FROM;else process.env.DREAM_NOTIFICATION_FROM=legacy;
  }
});

// Exactly one local PGlite lifecycle for all SQL assertions in this file.
test('event-local digest scheduling, read-only dry run, durable reservation, watermark, retries and webhook logging',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,8);
    const eventId=randomUUID();
    await db.query(`insert into events(id,legacy_id,organization_id,owner_id,token,name,presentation)
      values($1,'offline-founder-dinner',$2,$3,'offline-founder-dinner','Founder dinner (offline fixture)','{"strictness":60,"host":"Morgan"}')`,
      [eventId,f.org,f.people[0]]);
    await db.query("update scopes set event_id=$1,kind='event' where id=$2",[eventId,f.scope]);
    await db.query("update scope_memberships set role='organizer' where scope_id=$1 and person_id=$2",[f.scope,f.people[7]]);
    for(let i=0;i<8;i++)await db.query('update people set first_name=$1,last_name=$2 where id=$3',
      [['Morgan','Avery','Jordan','Sam','Riley','Casey','Taylor','Rowan'][i],'Test',f.people[i]]);
    const pair=async(a:number,b:number,score:number,status='new',at='2026-03-07T00:00:00Z')=>{
      const [left,right]=[f.people[a],f.people[b]].sort();
      await db.query(`insert into pair_scores(scope_id,person_a,person_b,headline_score,status,computed_at)
        values($1,$2,$3,$4,$5,$6) on conflict(scope_id,person_a,person_b)
        do update set headline_score=excluded.headline_score,status=excluded.status,computed_at=excluded.computed_at`,
        [f.scope,left,right,score,status,at]);
    };
    await pair(1,2,75);await pair(3,4,59);await pair(5,6,60,'seen');await pair(1,3,95,'accepted');
    const preview=async(at:string)=>(await db.query<{data:DigestDraft[]}>('select preview_organizer_digests($1) data',[at])).rows[0].data;
    const issues=async()=>(await db.query<{data:DigestConfigurationIssue[]}>('select organizer_digest_configuration_issues() data')).rows[0].data;
    const count=async(table:string)=>Number((await db.query<{n:number}>(`select count(*)::int n from ${table}`)).rows[0].n);
    const timezone=async(zone:string)=>{await db.query('update events set digest_timezone=$1 where id=$2',[zone,eventId]);};
    const discover=async(at:string)=>(await db.query<{n:number}>('select discover_organizer_digests($1) n',[at])).rows[0].n;
    assert.equal((await preview('2026-03-08T13:00:00Z')).length,0);
    assert.equal((await issues())[0].code,'missing_event_timezone','No guessed timezone');
    await assert.rejects(timezone('not/a-zone'),/valid IANA timezone/);
    await assert.rejects(timezone('EST'),/valid IANA timezone/);
    await timezone('America/New_York');
    await db.query(`update events set presentation=jsonb_set(presentation,'{strictness}','42') where id=$1`,[eventId]);
    assert.equal((await preview('2026-03-08T13:00:00Z')).length,0);
    assert.equal((await issues())[0].code,'invalid_event_strictness','Unsupported bands are explicit configuration issues');
    await db.query(`update events set presentation=jsonb_set(presentation,'{strictness}','60') where id=$1`,[eventId]);
    assert.equal((await preview('2026-03-07T13:59:59Z')).length,0);
    assert.equal((await preview('2026-03-07T14:00:00Z')).length,2,'9am before the spring DST shift');
    assert.equal((await preview('2026-03-08T12:59:59Z')).length,0);
    assert.equal((await preview('2026-03-08T13:00:00Z')).length,2,'9am after the spring DST shift');
    assert.equal((await preview('2026-11-01T13:59:59Z')).length,0);
    assert.equal((await preview('2026-11-01T14:00:00Z')).length,2,'9am after the fall DST shift');
    await timezone('Asia/Kathmandu');
    assert.equal((await preview('2026-03-08T03:14:59Z')).length,0);
    assert.equal((await preview('2026-03-08T03:15:00Z')).length,2,'45-minute timezone offset');
    await timezone('America/New_York');
    await db.query(`update events set presentation=jsonb_set(presentation,'{strictness}','75') where id=$1`,[eventId]);
    assert.ok((await preview('2026-03-08T13:00:00Z')).every(draft=>draft.pairs.length===1),'75 band excludes 60 and 59; no three-pair floor in digest');
    await db.query(`update events set presentation=jsonb_set(presentation,'{strictness}','50') where id=$1`,[eventId]);
    assert.ok((await preview('2026-03-08T13:00:00Z')).every(draft=>draft.pairs.length===3));
    await db.query(`update events set presentation=jsonb_set(presentation,'{strictness}','60') where id=$1`,[eventId]);
    const before=await count('organizer_digest_outbox');
    const dry=await dryRunOrganizerDigests('2026-03-08T13:00:00Z',{preview,issues,settings});
    assert.equal(dry.drafts.length,2);assert.equal(dry.issues.length,0);
    assert.ok(dry.drafts.every(d=>d.subject==='2 new matches in Founder dinner (offline fixture)'&&d.pairCount===2));
    assert.match(dry.drafts[0].text!,/View Matches: https:\/\/dream\.example\.invalid\/org\/events\/offline-founder-dinner\?tab=matches/);
    assert.equal(await count('organizer_digest_outbox'),before,'Dry run reserves nothing');
    assert.equal(await count('message_log'),0,'Dry run logs no send');
    assert.equal(await count('organizer_digest_watermarks'),0,'Dry run advances no watermark');
    process.stdout.write(`CP-D DIGEST OFFLINE DRY RUN ${JSON.stringify(dry)}\n`);
    const zero={...(await preview('2026-03-08T13:00:00Z'))[0],pairs:[]};
    assert.equal(organizerDigestMail(zero,settings()),null,'Zero count cannot produce mail');
    assert.equal(await discover('2026-03-08T13:05:00Z'),2,'Catch up on a slightly late worker tick');
    assert.equal(await discover('2026-03-08T13:05:00Z'),0,'One daily snapshot per event and organizer');
    assert.equal(await count('organizer_digest_items'),4);
    const claim=async()=>(await db.query<DigestJob>('select * from claim_organizer_digests()')).rows;
    const begin=async(job:DigestJob,mail:unknown)=>(await db.query<{mail:any}>('select begin_organizer_digest($1,$2,$3::jsonb) mail',
      [job.id,job.lease_token,JSON.stringify(mail)])).rows[0].mail;
    const finish=async(job:DigestJob,status:'submitted'|'failed',provider?:string)=>{
      await db.query('select finish_organizer_digest($1,$2,$3,$4)',[job.id,job.lease_token,status,provider??null]);
    };
    const claimed=await claim();assert.equal(claimed.length,2);assert.equal((await claim()).length,0);
    assert.equal(await begin({...claimed[0],lease_token:randomUUID()},{}),null,'Lease fencing rejects stale workers');
    let firstBatch=true,sends=0,failures=0;
    const sent:{key:string;mail:string}[]=[];
    const failedId=claimed[0].id;
    const deps:DigestDependencies={
      offlineOnly:true,issues,discover:async()=>0,claim:async()=>{if(firstBatch){firstBatch=false;return claimed;}return claim();},
      begin,finish:async(job,status,provider)=>{
        if(job.id!==failedId&&status==='submitted'){
          await db.query("select record_notification_event('digest-before-response',$1,'email.delivered','2026-03-08T13:05:00Z')",[provider]);
        }
        await finish(job,status,provider);
      },settings,logConfigurationIssues:()=>{},logFailure:()=>{failures++;},
      transport:async(mail,key)=>{sends++;sent.push({key,mail:JSON.stringify(mail)});if(key.endsWith(failedId)&&sends===1)throw Error('offline transport failure');return `mock-${key}`;},
    };
    await dispatchOrganizerDigests(deps);
    assert.equal(sends,2);assert.equal(failures,1);
    assert.equal(await count("message_log where digest_outbox_id is not null and status='delivered'"),1,'Webhook-before-response reconciliation also covers digests');
    assert.equal(await count('organizer_digest_watermarks'),1,'Only provider acceptance advances watermark');
    assert.equal((await claim()).length,0,'Failed digest respects retry backoff');
    await db.query("update organizer_digest_outbox set retry_at=now()-interval '1 second' where id=$1",[failedId]);
    deps.settings=()=>{throw Error('Retry must reuse persisted payload, not new settings');};
    await dispatchOrganizerDigests(deps);
    assert.equal(sends,3);assert.equal(await count('organizer_digest_watermarks'),2);
    const retried=sent.filter(s=>s.key.endsWith(failedId));
    assert.equal(retried.length,2);assert.equal(retried[0].key,retried[1].key);assert.equal(retried[0].mail,retried[1].mail);
    await dispatchOrganizerDigests(deps);assert.equal(sends,3,'Submitted digests never send twice');
    const provider=`mock-dream-organizer-digest-${failedId}`;
    await db.query("select record_notification_event('digest-delivery',$1,'email.delivered','2026-03-08T13:10:00Z')",[provider]);
    assert.equal(await count("message_log where digest_outbox_id is not null and status='delivered'"),2);
    await db.query("select record_notification_event('digest-bounce',$1,'email.bounced','2026-03-08T13:11:00Z')",[provider]);
    await db.query("select record_notification_event('digest-delivery',$1,'email.delivered','2026-03-08T13:10:00Z')",[provider]);
    assert.equal(await count("message_log where digest_outbox_id is not null and status='bounced'"),1);
    await pair(3,4,70,'new','2026-03-08T13:00:01Z');
    await pair(1,2,90,'seen','2026-03-08T14:00:00Z');
    assert.equal((await preview('2026-03-08T16:00:00Z')).length,0,'No second same-day digest');
    const tomorrow=await preview('2026-03-09T13:00:00Z');
    assert.equal(tomorrow.length,2);
    assert.ok(tomorrow.every(d=>d.pairs.length===1&&d.pairs[0].score===70),'Only newly qualifying unsent pair, not rescored old pair');
    assert.equal(await discover('2026-03-09T13:00:00Z'),2);
    const failedTransport:DigestDependencies={...deps,settings,claim,transport:async()=>{throw Error('offline retry test');}};
    for(let attempt=1;attempt<=3;attempt++){
      await dispatchOrganizerDigests(failedTransport);
      const attempts=(await db.query<{attempts:number}>("select attempts from organizer_digest_outbox where local_date='2026-03-09'")).rows;
      assert.ok(attempts.every(row=>row.attempts===attempt));
      await db.query("update organizer_digest_outbox set retry_at=now()-interval '1 second' where local_date='2026-03-09'");
    }
    assert.equal((await claim()).length,0,'Fourth attempt rejected');
    assert.equal((await preview('2026-03-10T13:00:00Z')).length,0,'Exhausted ambiguous pairs cannot silently rotate to another daily provider key');
    assert.equal(await count('organizer_digest_watermarks'),2);
    assert.equal(await discover('2026-03-10T13:00:00Z'),0,'Zero eligible pairs creates no outbox row');
    // A distinct new pair can still notify; revoked organizer is rechecked at send.
    await pair(2,4,88,'new','2026-03-09T14:00:00Z');
    assert.equal(await discover('2026-03-10T13:00:00Z'),2);
    const revoking=await claim();assert.equal(revoking.length,2);
    await db.query("update scope_memberships set left_at=now() where scope_id=$1 and person_id=$2",[f.scope,revoking[0].person_id]);
    assert.equal(await begin(revoking[0],organizerDigestMail(revoking[0],settings())),null);
    await db.query("update organizer_digest_outbox set first_attempt_at=now()-interval '24 hours',status='failed',retry_at=now() where id=$1",[revoking[1].id]);
    assert.equal((await claim()).length,0,'Unknown outcome is never replayed outside provider retention window');
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from organizer_digest_outbox'),/permission denied/);
    await assert.rejects(db.query('select preview_organizer_digests()'),/permission denied/);
  }finally{await db.exec('reset role');await db.close();}
});
