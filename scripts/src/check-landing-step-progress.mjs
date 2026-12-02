import assert from 'node:assert/strict';
import {stepProgress} from '../../artifacts/dream/src/hooks/landing/step-progress.ts';

assert.deepEqual(stepProgress([],0),{active:0,progress:0});
assert.deepEqual(stepProgress([300],1000),{active:0,progress:0});
for(const centres of [[100,600,1100,1600,2100],[100,800,950,1600,2500]]){
  centres.forEach((centre,index)=>{
    assert.deepEqual(stepProgress(centres,centre),{active:index,progress:index/(centres.length-1)});
  });
  let previous={active:0,progress:0};
  for(let line=-100;line<=2800;line++){
    const next=stepProgress(centres,line);
    assert(next.progress>=previous.progress&&next.active>=previous.active);
    assert(next.progress>=0&&next.progress<=1);
    previous=next;
  }
  for(let i=centres.length-1;i>=0;i--)assert.equal(stepProgress(centres,centres[i]).active,i);
  assert.deepEqual(stepProgress(centres,-1000),{active:0,progress:0});
  assert.deepEqual(stepProgress(centres,10000),{active:4,progress:1});
}
assert.deepEqual(stepProgress([100,600,1100,1600,2100],350),{active:1,progress:0.125});
console.log('Step progress passed forward, reverse, jumps, uneven spacing, exact dot positions and clamping.');
