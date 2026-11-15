import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {invitePath} from '../src/lib/attendee/invite-link';

for (const value of ['foundry-11',' foundry-11 ','/i/foundry-11','https://dream.example/i/foundry-11','https://dream.example/i/foundry-11/?welcome=1#start','https://dream.example/platform/i/foundry-11']) {
  assert.equal(invitePath(value),'/i/foundry-11',value);
}
for (const value of ['', ' ', 'https://dream.example/privacy', 'javascript:alert(1)', '//evil.example/i/code', 'https://user:secret@dream.example/i/code', '/i/a%2Fb', '/i/%', '/i/../admin', 'not a link', 'x'.repeat(513)]) {
  assert.equal(invitePath(value),null,value);
}
for (const file of ['components/marketing-shell.tsx','pages/Landing.tsx','pages/SignIn.tsx']) {
  const source=readFileSync(new URL(`../src/${file}`,import.meta.url),'utf8');
  assert.ok(!source.includes('to="/i/long-table"'),`${file} must not point public join buttons at a demo invite`);
  assert.ok(source.includes('to="/join"'));
}
console.log('invite entry and public join-link regressions passed');
