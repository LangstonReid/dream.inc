import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
import {SCORING_MODEL,LABEL_MODEL,EMBEDDING_MODEL} from '../ai/models.js';

test('actual token costs settle reservations atomically without double counting',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,2);
    await db.query('update organizations set ai_budget_cents=1 where id=$1',[f.org]);
    const reserve=async(model:string,cents:number)=>(await db.query<{id:string}>(
      "select reserve_spend($1,'score',$2,$3) id",[f.scope,model,cents])).rows[0].id;
    const totals=async()=>(await db.query<{actual_cents:string;reserved_cents:string}>(
      'select * from matching_budget_totals where organization_id=$1',[f.org])).rows[0];
    const id=await reserve(SCORING_MODEL,.9);
    await assert.rejects(reserve(SCORING_MODEL,.2),/budget/);
    const a=await db.query<{id:string}>('select settle_spend($1,1000,100,400) id',[id]);
    const b=await db.query<{id:string}>('select settle_spend($1,1000,100,400) id',[id]);
    assert.equal(a.rows[0].id,b.rows[0].id);
    assert.equal(Number((await totals()).actual_cents),.036);
    assert.equal(Number((await totals()).reserved_cents),0);
    const next=await reserve(LABEL_MODEL,.9);
    await db.query('select release_spend($1)',[next]);
    assert.equal(Number((await totals()).reserved_cents),0);
    const embed=await reserve(EMBEDDING_MODEL,.5);
    await db.query('select settle_spend($1,1000,0,0)',[embed]);
    assert.equal(Number((await totals()).actual_cents),.038);
    const metrics=(await db.query<{m:any}>('select matching_admin_metrics() m')).rows[0].m;
    const org=metrics.monthly_spend_by_organization.find((o:any)=>o.organization_id===f.org);
    assert.equal(Number(org.spent_cents),.038);
    assert.equal(Number(org.remaining_cents),.962);
    assert.equal((await db.query<{n:number}>('select count(*)::int n from ai_spend_ledger where not reservation')).rows[0].n,2);
    await assert.rejects(db.query('delete from ai_spend_resolutions'),/append-only/);
    await assert.rejects(db.query('update ai_spend_ledger set cents=0'),/append-only/);
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select settle_spend($1,1,1,0)',[id]),/permission denied/);
  }finally{await db.close();}
});
