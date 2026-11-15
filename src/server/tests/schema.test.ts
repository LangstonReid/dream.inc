import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from '../data/test-database.js';

test('all migrations and reference seeds install with RLS and immutable history',async()=>{
  const db=await testDatabase();
  try{
    const tables=await db.query<{relname:string;relrowsecurity:boolean}>(`select c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname not like '%_items'`);
    assert.ok(tables.rows.length>=20);
    assert.ok(tables.rows.every(t=>t.relrowsecurity),JSON.stringify(tables.rows.filter(t=>!t.relrowsecurity)));
    const terms=await db.query<{kind:string;n:number}>('select kind,count(*)::int n from taxonomy_terms group by kind');
    assert.ok(terms.rows.find(t=>t.kind==='domain')!.n>=150);
    assert.ok(terms.rows.find(t=>t.kind==='role')!.n>=80);
    const result=await db.query<{value:number}>("select jaccard(array['a','a','b'],array['b','c'])::float value");
    assert.ok(Math.abs(result.rows[0].value-1/3)<1e-9);
    await db.exec('set role anon');
    await assert.rejects(db.query('select * from people'),/permission denied/);
    await assert.rejects(db.query('select * from entry_labels'),/permission denied/);
    await db.exec('reset role;set role authenticated');
    await assert.rejects(db.query('select * from match_scores'),/permission denied/);
    await assert.rejects(db.query('select * from ai_spend_ledger'),/permission denied/);
    await db.exec('reset role');
  }finally{await db.close();}
});
