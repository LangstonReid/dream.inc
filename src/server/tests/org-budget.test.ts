import assert from 'node:assert/strict';
import {test} from 'node:test';
import {testDatabase} from '../data/test-database.js';
import {createFixture} from '../data/synthetic-fixtures.js';
import {SCORING_MODEL} from '../ai/models.js';
import {budgetChangeSql} from '../ops/org-budget.js';

test('operator budget changes guard identity, preserve liabilities and cannot adjust QA',async()=>{
  const db=await testDatabase();
  try{
    const f=await createFixture(db,2);
    const name="Budget's $budget$ room";
    await db.query('update organizations set name=$1,ai_budget_cents=100 where id=$2',[name,f.org]);
    const reserve=async(n:number)=>(await db.query<{id:string}>(
      "select reserve_spend($1,'score',$2,$3) id",[f.scope,SCORING_MODEL,n])).rows[0].id;
    const first=await reserve(70);
    await db.exec(budgetChangeSql(f.org,name,100,150));
    assert.equal((await db.query<{ai_budget_cents:number}>('select ai_budget_cents from organizations where id=$1',[f.org])).rows[0].ai_budget_cents,150);
    await assert.rejects(db.exec(budgetChangeSql(f.org,name,150,60)),/committed liability/);
    await assert.rejects(db.exec(budgetChangeSql(f.org,'Wrong room',150,200)),/Organization or budget changed/);
    await assert.rejects(db.exec(budgetChangeSql(f.org,name,100,200)),/Organization or budget changed/);
    await db.query('select settle_spend($1,1000000,0,0)',[first]);
    await reserve(5);
    await assert.rejects(db.exec(budgetChangeSql(f.org,name,150,29)),/committed liability/);
    await db.exec(budgetChangeSql(f.org,name,150,30));
    const spend=(await db.query<{actual_cents:string;reserved_cents:string}>('select * from matching_budget_totals where organization_id=$1',[f.org])).rows[0];
    assert.equal(Number(spend.actual_cents),25);
    assert.equal(Number(spend.reserved_cents),5);
    await db.query(`update scopes set labels='{"fixture":"protected-test"}' where id=$1`,[f.scope]);
    await assert.rejects(db.exec(budgetChangeSql(f.org,name,30,300)),/QA budget/);
    assert.throws(()=>budgetChangeSql(f.org,name,30,NaN),/Invalid/);
    assert.throws(()=>budgetChangeSql(f.org,name,30,1.5),/Invalid/);
    assert.throws(()=>budgetChangeSql('invalid',name,30,300),/Invalid/);
  }finally{await db.close();}
});
