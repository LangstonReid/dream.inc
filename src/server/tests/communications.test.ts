import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
import {notificationText} from '../notifications.js';
import {communicationInput} from '../data/communications.js';

test('separate members see the same introduction and persisted messages only after mutual consent',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,6);
    const [host,a,b,outsider]=f.people;
    const d=f.rows.find(r=>r.person===a&&r.side==='dream')!;
    const g=f.rows.find(r=>r.person===b&&r.side==='give')!;
    await db.query(`insert into match_scores(scope_id,dream_version_id,give_version_id,prescore,llm_score,dims,scorer_version) values($1,$2,$3,90,90,'{"direct":9,"indirect":9,"velocity":9,"context":9,"actionability":9}',1)`,[f.scope,d.version,g.version]);
    await db.query('select recompute_scope_pairs($1)',[f.scope]);
    const call=async<T=any>(actor:string,operation:string,payload:Record<string,unknown>={})=>{
      return (await db.query<{data:T}>('select communicate($1,$2,$3::jsonb) data',[actor,operation,JSON.stringify(payload)])).rows[0].data;
    };
    await call(a,'preferences',{introductions:true,messages:true});
    const m=(await db.query<{id:string}>("select pair_action($1,$2,$3,$4,'accept') id",[host,f.scope,a,b])).rows[0].id;
    // These are independent server reads keyed by different authenticated
    // identities. No browser, shared localStorage or local demo state exists.
    const inboxA=await call(a,'inbox'),inboxB=await call(b,'inbox');
    assert.equal(inboxA.threads[0].id,m);assert.equal(inboxB.threads[0].id,m);
    assert.equal(inboxA.threads[0].unlocked,false);
    assert.equal((await call(outsider,'inbox')).threads.length,0);
    assert.equal((await db.query<{n:number}>('select count(*)::int n from notification_outbox')).rows[0].n,1,'Only explicit opt-in enqueues an alert');
    const clientId=randomUUID();
    const send={matchId:m,clientId,text:'Hello from member A'};
    await assert.rejects(call(a,'send',send),/Both members/);
    await db.query('select respond_to_match($1,$2,true)',[a,m]);
    await assert.rejects(call(a,'send',send),/Both members/);
    await db.query('select respond_to_match($1,$2,true)',[b,m]);
    await assert.rejects(call(outsider,'send',send),/Access denied/);
    await call(a,'send',send);
    await call(a,'send',send); // Retry after a lost network response.
    assert.equal((await call(b,'inbox')).threads[0].messages.length,1);
    assert.equal((await call(b,'inbox')).threads[0].messages[0].text,send.text);
    assert.equal((await call(b,'inbox')).threads[0].messages[0].from,'them');
    assert.equal((await call(a,'inbox')).threads[0].messages[0].from,'me');
    assert.equal((await db.query<{n:number}>('select count(*)::int n from notification_outbox')).rows[0].n,1,'Recipient B has not opted into email');
    await assert.rejects(call(a,'send',{...send,text:'Changed replay'}),/retry does not match/);
    await call(b,'preferences',{introductions:false,messages:true});
    await call(a,'send',{...send,clientId:randomUUID(),text:'Second message'});
    assert.equal((await db.query<{n:number}>("select count(*)::int n from notification_outbox where kind='message'")).rows[0].n,1);
    const notice=(await db.query<{id:string}>('select id from notification_outbox where person_id=$1',[a])).rows[0].id;
    await db.query("update notification_outbox set status='failed',attempts=1 where id=$1",[notice]);
    await assert.rejects(call(outsider,'retry_notification',{notificationId:notice}),/cannot be retried/);
    await call(a,'retry_notification',{notificationId:notice});
    await db.exec("update notification_outbox set run_after=now()-interval '1 second' where kind='message'");
    const firstClaim=(await db.query<{id:string}>('select id from claim_message_notifications()')).rows;
    assert.ok(firstClaim.length>0);
    assert.equal((await db.query('select id from claim_message_notifications()')).rows.length,0,'Active delivery leases cannot be claimed twice');
    for(let i=0;i<28;i++)await call(a,'send',{...send,clientId:randomUUID(),text:`Rate-limit check ${i}`});
    await assert.rejects(call(a,'send',{...send,clientId:randomUUID()}),/30 messages/);
    await call(a,'send',send); // Valid retry is allowed even at the rate limit.
    await db.query('select respond_to_match($1,$2,false)',[b,m]);
    await assert.rejects(call(a,'send',{...send,clientId:randomUUID()}),/Access denied/);
    assert.equal((await call(a,'inbox')).threads.length,0,'Withdrawal hides the thread from the counterpart');
    assert.equal((await call(b,'inbox')).threads[0].messages.length,0,'Withdrawal locks message history for the decliner');
    assert.equal((await call(b,'inbox')).threads[0].status,'You passed');
    await db.query('select respond_to_match($1,$2,true)',[b,m]);
    await call(b,'report',{matchId:m,reason:'Unwanted contact. Please review.'});
    await assert.rejects(call(a,'send',{...send,clientId:randomUUID()}),/Access denied/);
    await assert.rejects(db.query('select respond_to_match($1,$2,true)',[a,m]),/Access denied/);
    const reports=await call(host,'reports');assert.equal(reports.length,1);
    assert.equal((await call(outsider,'reports')).length,0);
    await assert.rejects(call(outsider,'moderate',{matchId:m,reportId:reports[0].id}),/Access denied/);
    await call(host,'moderate',{matchId:m,reportId:reports[0].id});
    assert.equal((await call(host,'reports'))[0].status,'resolved');
    assert.equal((await call(b,'inbox')).threads[0].blocked,true);
    assert.equal((await call(a,'inbox')).threads.length,0,'Moderation does not reveal a declined thread again');
    await db.query('update scope_memberships set left_at=now() where scope_id=$1 and person_id=$2',[f.scope,b]);
    assert.equal((await call(a,'inbox')).threads.length,0,'A departed participant cannot leave an active conversation behind');
    await assert.rejects(call(b,'block',{matchId:m}),/Access denied/);
    await db.exec('set role authenticated');
    assert.equal((await db.query('select * from conversation_messages')).rows.length,0,'Participant RLS denies unauthenticated identity');
    await assert.rejects(db.query('select * from communication_reports'),/permission denied/);
    await assert.rejects(db.query('select communicate($1,\'inbox\')',[a]),/permission denied/);
  }finally{await db.exec('reset role');await db.close();}
});

test('communication requests reject identity spoofing and alert text contains no member content',()=>{
  assert.equal(communicationInput.safeParse({operation:'send',matchId:randomUUID(),clientId:randomUUID(),text:'Hello',senderId:randomUUID()}).success,false);
  assert.equal(communicationInput.safeParse({operation:'send',matchId:randomUUID(),clientId:randomUUID(),text:'   '}).success,false);
  assert.match(notificationText('introduction'),/both members accept/);
  assert.match(notificationText('message'),/Sign in/);
});
