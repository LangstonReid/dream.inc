import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
import {membershipConfirmationMail,dispatchMembershipConfirmations} from '../membership-confirmations.js';

test('membership confirmation uses the approved copy and escapes HTML',()=>{
  const mail=membershipConfirmationMail({to:'member@example.invalid',firstName:'Taylor <script>',eventName:'Dinner <b>club</b>'},
    {from:'hello@dream.inc',matchesUrl:'https://dream.example.invalid/matches'});
  assert.equal(mail.subject,'You’re in: Dinner <b>club</b>');
  assert.ok(mail.text.includes('Your profile is saved, and you’ve joined'));
  assert.ok(mail.text.includes('https://dream.example.invalid/profile'));
  assert.ok(!mail.html.includes('<b>club</b>'));
  assert.ok(mail.html.includes('&lt;b&gt;club&lt;/b&gt;'));
  assert.equal(mail.from,'Dream <hello@dream.inc>');
});

test('confirmation dispatcher uses a stable send key and retains failures for retry',async()=>{
  const n={id:'notice',scope_id:'scope',person_id:'person',locked_at:'now',mail:null};
  const statuses:string[]=[],keys:string[]=[];
  let fail=false;
  const deps={
    claim:async()=>[n],
    recipient:async()=>({to:'member@example.invalid',firstName:'Taylor',eventName:'Dinner'}),
    begin:async(_n:unknown,mail:ReturnType<typeof membershipConfirmationMail>)=>mail,
    finish:async(_n:unknown,status:string)=>{statuses.push(status);},
    transport:async(_mail:unknown,key:string)=>{keys.push(key);if(fail)throw Error('offline');return 'provider-id';},
    settings:()=>({from:'hello@dream.inc',matchesUrl:'https://dream.example.invalid/matches'}),
    logFailure:()=>undefined,
  };
  await dispatchMembershipConfirmations(undefined,deps);
  fail=true;
  await dispatchMembershipConfirmations(undefined,deps);
  assert.deepEqual(keys,['dream-membership-confirmation-notice','dream-membership-confirmation-notice']);
  assert.deepEqual(statuses,['submitted','failed']);
});

test('completion queue deduplicates, fences leases, reconciles webhooks and redacts deleted accounts',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,3);
    await db.exec('insert into auth.users(id,email) select id,email from people; update people set auth_user_id=id');
    const event={id:'welcome-event',name:'Evening gathering',token:'welcome-gathering',active:true};
    const eid=(await db.query<{id:string}>('select capture_save_event($1,$2::jsonb) id',[f.people[0],JSON.stringify(event)])).rows[0].id;
    const scope=(await db.query<{id:string}>('select id from scopes where event_id=$1',[eid])).rows[0].id;
    await db.query("select capture_join($1,$2,'{}')",[f.people[1],event.id]);
    assert.equal((await db.query('select * from membership_confirmation_outbox')).rows.length,0);
    await db.query('update scope_memberships set onboarding_completed_at=now() where scope_id=$1 and person_id=$2',[scope,f.people[1]]);
    const notice=(await db.query<{id:string}>('select id from membership_confirmation_outbox')).rows[0];
    assert.equal((await db.query<{id:string}>('select enqueue_membership_confirmation($1,$2) id',[f.people[1],scope])).rows[0].id,notice.id);
    await db.query('update scope_memberships set onboarding_completed_at=now() where scope_id=$1 and person_id=$2',[scope,f.people[1]]);
    assert.equal((await db.query('select * from membership_confirmation_outbox')).rows.length,1);
    const claimed=(await db.query<{locked_at:string}>('select * from claim_membership_confirmations($1)',[notice.id])).rows[0];
    assert.equal((await db.query('select * from claim_membership_confirmations($1)',[notice.id])).rows.length,0);
    const mail={to:['member@example.invalid'],text:'Private greeting',subject:'You are in',from:'hello@dream.inc',html:''};
    const begin=async(lease:string)=>db.query<{mail:unknown}>('select begin_membership_confirmation($1,$2,$3::jsonb) mail',[notice.id,lease,JSON.stringify(mail)]);
    assert.equal((await begin('2000-01-01T00:00:00Z')).rows[0].mail,null);
    assert.deepEqual((await begin(claimed.locked_at)).rows[0].mail,mail);
    await db.query("select record_notification_event('welcome-webhook','provider-welcome','email.delivered',now())");
    await db.query("select finish_membership_confirmation($1,$2,'submitted','provider-welcome')",[notice.id,claimed.locked_at]);
    assert.equal((await db.query<{status:string}>('select status from message_log where membership_confirmation_id=$1',[notice.id])).rows[0].status,'delivered');
    assert.equal((await db.query('select * from claim_membership_confirmations($1)',[notice.id])).rows.length,0);
    await db.query('update people set auth_user_id=null where id=$1',[f.people[1]]);
    assert.equal((await db.query<{mail:unknown}>('select mail from membership_confirmation_outbox where id=$1',[notice.id])).rows[0].mail,null);
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from membership_confirmation_outbox'),/permission denied/);
    await assert.rejects(db.query('select claim_membership_confirmations()'),/permission denied/);
    await db.exec('reset role');
    await db.query("update scopes set labels='{\"fixture\":\"test\"}' where id=$1",[scope]);
    await db.query("select capture_join($1,$2,'{}')",[f.people[2],event.id]);
    await db.query('update scope_memberships set onboarding_completed_at=now() where scope_id=$1 and person_id=$2',[scope,f.people[2]]);
    assert.equal((await db.query('select * from membership_confirmation_outbox')).rows.length,1);
    await assert.rejects(db.query('select enqueue_membership_confirmation($1,$2)',[f.people[2],scope]),/Completed real membership/);
  }finally{await db.close();}
});
