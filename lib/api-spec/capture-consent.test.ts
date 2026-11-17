import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CaptureRequestBody} from '../api-zod/src/generated/api';
import {CaptureInputAction,type CaptureInput} from '../api-client-react/src/generated/api.schemas';

test('generated capture schemas and client actions include both introduction responses',()=>{
  for(const action of ['accept-intro','decline-intro'] as const){
    const input:CaptureInput={action,payload:{id:'00000000-0000-4000-8000-000000000001'}};
    assert.equal(CaptureInputAction[action],action);
    assert.deepEqual(CaptureRequestBody.parse(input),input);
  }
  assert.equal(CaptureRequestBody.safeParse({action:'invented-intro'}).success,false);
});
