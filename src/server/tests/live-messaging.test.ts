import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
import {messageNudgeMail} from '../message-nudges.js';

test('live messages enforce consent, participant isolation, rate limits, cursors, reads, delayed dedupe and erasure',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,4),[host,a,b,outsider]=f.people;
    await db.exec("insert into auth.users(id,email) select id,email from people; update people set auth_user_id=id,first_name='Member',display_name='Member'");
    const event=(await db.query<{id:string}>(`insert into events(legacy_id,organization_id,owner_id,token,name)
      values('message-test',$1,$2,'message-test','Messaging room') returning id`,[f.org,host])).rows[0].id;
    await db.query('update scopes set event_id=$1 where id=$2',[event,f.scope]);
    const d=f.rows.find(r=>r.person===a&&r.side==='dream')!,g=f.rows.find(r=>r.person===b&&r.side==='give')!;
    await db.query(`insert into match_scores(scope_id,dream_version_id,give_version_id,prescore,llm_score,dims,scorer_version)
      values($1,$2,$3,90,90,'{"direct":9,"indirect":9,"velocity":9,"context":9,"actionability":9}',1)`,[f.scope,d.version,g.version]);
    await db.query('select recompute_scope_pairs($1)',[f.scope]);
    const match=(await db.query<{id:string}>("select pair_action($1,$2,$3,$4,'accept') id",[host,f.scope,a,b])).rows[0].id;
    assert.equal((await db.query('select * from conversations')).rows.length,0);
    await db.query('select respond_to_match($1,$2,true)',[a,match]);
    assert.equal((await db.query('select * from conversations')).rows.length,0);
    await db.query('select respond_to_match($1,$2,true)',[b,match]);
    const cid=(await db.query<{id:string}>('select id from conversations where match_id=$1',[match])).rows[0].id;
    await db.query('select respond_to_match($1,$2,true)',[b,match]);
    assert.equal((await db.query('select * from conversations')).rows.length,1);
    const call=async(actor:string,action:string,payload:Record<string,unknown>={})=>
      (await db.query<{data:any}>('select live_conversation($1,$2,$3::jsonb) data',[actor,action,JSON.stringify({conversationId:cid,...payload})])).rows[0].data;
    assert.equal((await call(outsider,'conversations')).length,0);
    // The live database supplies exact matched versions, not current profile slots.
    for(const [actor,direction] of [[a,'help-you'],[b,'help-other']] as const){
      const thread=(await call(actor,'conversations'))[0];
      const cards=(await db.query<{data:any}>('select attendee_intro_matches($1) data',[actor])).rows[0].data;
      const card=cards.find((row:any)=>row.id===match);
      assert.equal(card.direction,direction);
      assert.ok(thread.dream);assert.ok(thread.give);
      assert.equal(thread.dream,direction==='help-you'?card.mine:card.theirs);
      assert.equal(thread.give,direction==='help-you'?card.theirs:card.mine);
    }
    for(const action of ['messages','send','mark-read'])
      await assert.rejects(call(outsider,action,{text:'No',clientId:randomUUID()}),/Access denied/);
    const clientId=randomUUID();
    const first=await call(a,'send',{clientId,text:' <b>Hi</b> Amara https://example.com '});
    assert.equal(first.text,'Hi Amara https://example.com');
    assert.equal((await call(a,'send',{clientId,text:' <b>Hi</b> Amara https://example.com '})).id,first.id);
    assert.equal((await call(b,'conversations'))[0].unread,1);
    assert.equal((await call(b,'messages')).messages[0].from,'them');
    await assert.rejects(call(a,'send',{clientId:randomUUID(),text:'x'.repeat(2001)}),/2000/);
    await assert.rejects(call(a,'send',{clientId:randomUUID(),text:'<b></b>'}),/2000/);
    await call(b,'mark-read',{messageId:first.id});
    assert.equal((await call(b,'conversations'))[0].unread,0);

    await db.query("select communicate($1,'preferences','{\"introductions\":false,\"messages\":true}')",[b]);
    const readMessage=await call(a,'send',{clientId:randomUUID(),text:'Read before the nudge'});
    await call(b,'mark-read',{messageId:readMessage.id});
    assert.equal((await db.query("select * from claim_message_notifications()")).rows.length,0,'Not eligible before ten minutes');
    await db.exec("update notification_outbox set run_after=now()-interval '1 second' where kind='message'");
    const readNotice=(await db.query<any>('select * from claim_message_notifications()')).rows[0];
    assert.equal((await db.query<{data:unknown}>('select prepare_message_nudge($1,$2) data',[readNotice.id,readNotice.locked_at])).rows[0].data,null);
    for(let i=0;i<3;i++)await call(a,'send',{clientId:randomUUID(),text:`Unread ${i}`});
    assert.equal((await call(b,'conversations'))[0].unread,3);
    assert.equal((await db.query<{ok:boolean}>("select bool_and(run_after=created_at+interval '10 minutes') ok from notification_outbox where status='pending' and kind='message'")).rows[0].ok,true);
    await db.exec("update notification_outbox set run_after=now()-interval '1 second' where kind='message'");
    const deliver=async()=>{
      for(const notice of (await db.query<any>('select * from claim_message_notifications()')).rows){
        if(notice.kind!=='message')continue;
        const prepared=(await db.query<{data:any}>('select prepare_message_nudge($1,$2) data',[notice.id,notice.locked_at])).rows[0].data;
        if(!prepared)continue;
        assert.ok(prepared.context?.count>=1);
        await db.query("select save_message_nudge_mail($1,$2,'{\"text\":\"saved mail\"}')",[notice.id,notice.locked_at]);
        await db.query('select begin_notification($1,$2)',[notice.id,notice.locked_at]);
        await db.query("select finish_notification($1,$2,'submitted',null,$3)",[notice.id,notice.locked_at,randomUUID()]);
      }
    };
    await deliver();
    assert.equal((await db.query('select * from notification_log')).rows.length,1,'Three messages produce one email');
    await call(a,'send',{clientId:randomUUID(),text:'Fourth unread'});
    await db.exec("update notification_outbox set run_after=now()-interval '1 second' where kind='message' and status='pending'");
    await deliver();
    assert.equal((await db.query('select * from notification_log')).rows.length,1,'One-hour suppression');
    await db.exec("update notification_log set sent_at=now()-interval '61 minutes'; update notification_outbox set run_after=now()-interval '1 second' where kind='message' and status='pending'");
    await deliver();
    assert.equal((await db.query('select * from notification_log')).rows.length,2,'New unread after cooldown is eligible');
    const sent=(await db.query<{n:number}>('select count(*)::int n from conversation_messages where sender_id=$1',[a])).rows[0].n;
    for(let i=sent;i<30;i++)await call(a,'send',{clientId:randomUUID(),text:`Limit ${i}`});
    await assert.rejects(call(a,'send',{clientId:randomUUID(),text:'Thirty first'}),e=>e instanceof Error&&'code' in e&&e.code==='P0429');
    await call(a,'send',{clientId,text:' <b>Hi</b> Amara https://example.com '});
    // Isolated history rows exercise pagination without bypassing a live account's limit.
    for(let i=0;i<25;i++)await db.query(`insert into conversation_messages(match_id,conversation_id,sender_id,client_id,body,created_at)
      values($1,$2,$3,$4,$5,now()-interval '2 hours')`,[match,cid,a,randomUUID(),`Earlier ${i}`]);
    const page=await call(b,'messages');assert.equal(page.messages.length,50);assert.ok(page.nextCursor);
    const older=await call(b,'messages',{cursor:page.nextCursor});assert.equal(older.messages.length,5);assert.equal(older.nextCursor,null);
    assert.equal(new Set([...page.messages,...older.messages].map(m=>m.id)).size,55);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[outsider]);
    await db.exec('set role authenticated');
    assert.equal((await db.query('select * from messages')).rows.length,0);
    assert.equal((await db.query('select * from conversations')).rows.length,0);
    await assert.rejects(db.query("insert into conversation_reads values($1,$2,now())",[cid,outsider]),/permission denied/);
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[b]);
    await db.exec('set role authenticated');
    assert.equal((await db.query('select * from messages')).rows.length,55);
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[a]);
    await db.exec('set role authenticated');
    await db.query('select dream_delete_account()');
    await db.exec('reset role');
    assert.equal((await db.query<{n:number}>("select count(*)::int n from conversation_messages where body='Message removed'")).rows[0].n,55);
    const archive=await call(b,'conversations');assert.equal(archive.length,1);assert.equal(archive[0].unlocked,false);
    assert.equal((await call(b,'messages')).messages[0].text,'Message removed');
    await assert.rejects(call(b,'send',{clientId:randomUUID(),text:'Closed'}),/Access denied/);
  }finally{await db.close();}
});

test('nudge copy is escaped, limited, host-branded and links to the exact thread',()=>{
  const mail=messageNudgeMail({to:'member@example.invalid',sender:'Owen Hart',host:'Dinner host',replyTo:'host@example.invalid',
    conversationId:randomUUID(),preview:'<script>unsafe</script> — hello',count:3},
    {from:'hello@dream.inc',matchesUrl:'https://dream.example.invalid/matches'});
  assert.equal(mail.subject,'Owen wrote to you on Dream');
  assert.ok(mail.text.includes('3 unread messages'));assert.ok(!mail.text.includes('—'));
  assert.ok(!mail.html.includes('<script>'));assert.ok(mail.html.includes('&lt;script&gt;'));
  assert.ok(mail.text.includes('/messages/'));assert.equal(mail.reply_to,'host@example.invalid');
});
