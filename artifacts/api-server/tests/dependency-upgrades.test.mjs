import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import express from 'express';

test('patched request parsers preserve valid bodies, enforce limits and reject malformed JSON',async()=>{
  const app=express();
  app.use(express.json({limit:'1kb'}));
  app.use(express.urlencoded({extended:true,limit:'1kb'}));
  app.post('/parse',(req,res)=>res.json(req.body));
  app.use((error,_req,res,_next)=>res.status(error.status||500).json({type:error.type}));
  const server=app.listen(0,'127.0.0.1');
  try{
    await once(server,'listening');
    const url=`http://127.0.0.1:${server.address().port}/parse`;
    const json=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({dream:'Learn SQL',gives:['Review a pitch deck']})});
    assert.equal(json.status,200);
    assert.deepEqual(await json.json(),{dream:'Learn SQL',gives:['Review a pitch deck']});
    const form=await fetch(url,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:'member[name]=Maya&gives[]=Review+a+pitch+deck&__proto__[polluted]=yes'});
    assert.equal(form.status,200);
    assert.deepEqual(await form.json(),{member:{name:'Maya'},gives:['Review a pitch deck']});
    assert.equal({}.polluted,undefined);
    const invalid=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:'{"dream":'});
    assert.equal(invalid.status,400);
    assert.deepEqual(await invalid.json(),{type:'entity.parse.failed'});
    const oversized=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({dream:'x'.repeat(2048)})});
    assert.equal(oversized.status,413);
    assert.deepEqual(await oversized.json(),{type:'entity.too.large'});
  }finally{
    server.closeAllConnections();
    await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
  }
});
