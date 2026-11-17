import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Job} from '../data/jobs.js';
import {tick} from '../jobs/worker.js';

const job:Job={id:'job-id',kind:'score_entry',entry_id:'entry-id',scope_id:'scope-id',attempts:1,lease_token:'lease'};

test('worker claims and processes scoring before notification dispatch',async()=>{
  const order:string[]=[];
  const worked=await tick({
    claimJob:async()=>{order.push('claim');return job;},
    processJob:async()=>{order.push('score');},
    finishJob:async()=>{order.push('finish');},
    dispatchNotifications:async()=>{order.push('notify');},
    logNotificationFailure:()=>{order.push('log');},
  });
  assert.equal(worked,true);
  assert.deepEqual(order,['claim','score','finish','notify']);
});

test('notification failure is logged and does not make the worker tick fail',async()=>{
  const order:string[]=[];
  const worked=await tick({
    claimJob:async()=>{order.push('claim');return undefined;},
    processJob:async()=>{order.push('score');},
    finishJob:async()=>{order.push('finish');},
    dispatchNotifications:async()=>{order.push('notify');throw new Error('missing function');},
    logNotificationFailure:()=>{order.push('log');},
  });
  assert.equal(worked,false);
  assert.deepEqual(order,['claim','notify','log']);
});
