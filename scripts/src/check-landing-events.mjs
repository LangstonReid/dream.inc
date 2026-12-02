import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';

const events=[];
globalThis.window={dispatchEvent:event=>{events.push(event);return true;}};
const source=stripTypeScriptTypes(await readFile('artifacts/dream/src/lib/landing-analytics.ts','utf8'));
const {landingEvent}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const names=['cta_click','howitworks_step_view','howitworks_dot_click','statement_complete',
  'pricing_fit_select','video_play','faq_open','quote_nav'];
for(const name of names)landingEvent(name,{label:'Get started',location:'hero',step:1,
  option:'event',id:'faq-members',direction:'next',index:1,private_content:'must not be emitted'});
assert.deepEqual(events.map(event=>event.detail.name),names);
assert(events.every(event=>event.type==='dream:landing-event'));
assert(events.every(event=>!('private_content' in event.detail.properties)));
assert.deepEqual(events[0].detail.properties,{label:'Get started',location:'hero'});
assert.deepEqual(events[3].detail.properties,{});
assert.deepEqual(events[7].detail.properties,{direction:'next',index:1});
delete globalThis.window;
assert.doesNotThrow(()=>landingEvent('cta_click'));
console.log('All eight landing events passed property filtering and server-render safety checks.');
