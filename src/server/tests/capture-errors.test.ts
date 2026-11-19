import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CaptureStageError,captureFailureDiagnostic} from '../capture-errors.js';
import {checked} from '../data/client.js';

test('capture diagnostics identify save stages without logging private error contents',()=>{
  const secret='private attendee text, token and SQL details';
  const error=new CaptureStageError('prepare_entry',
    new Error(`Classifier omitted signaled provider_tags ${secret}`),'give',2);
  assert.deepEqual(captureFailureDiagnostic(error),{
    kind:'classifier_validation',stage:'prepare_entry',side:'give',position:2,
  });
  assert.ok(!JSON.stringify(captureFailureDiagnostic(error)).includes(secret));
  assert.deepEqual(captureFailureDiagnostic(new Error(secret)),{kind:'unknown'});
  assert.deepEqual(captureFailureDiagnostic(new SyntaxError(secret)),{kind:'provider_output'});
});

test('database error retains only a validated code for structured diagnostics',()=>{
  const failure={data:null,error:{message:'private SQL values',code:'23505'}};
  assert.throws(()=>checked(failure),error=>{
    assert.deepEqual(captureFailureDiagnostic(new CaptureStageError('commit_membership',error)),{
      kind:'database',database_code:'23505',stage:'commit_membership',side:undefined,position:undefined,
    });
    return true;
  });
  assert.throws(()=>checked({data:null,error:{message:'private',code:'private-token'}}),error=>{
    assert.deepEqual(captureFailureDiagnostic(error),{kind:'unknown'});
    return true;
  });
});
