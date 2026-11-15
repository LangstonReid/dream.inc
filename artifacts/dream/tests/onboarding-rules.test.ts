// Pure-function regression checks (no browser). Run from artifacts/dream:
//   $(ls -d ../../node_modules/.pnpm/esbuild@*/node_modules/esbuild/bin/esbuild | head -1) tests/onboarding-rules.test.ts --bundle --platform=node --format=esm --alias:@=./src --outfile=/tmp/t.mjs && node /tmp/t.mjs
import assert from 'node:assert/strict';
const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } } as Storage;
const { typedFollowups, typedSynthesis } = await import('../src/lib/attendee/drafting');
const { migrateDraft, newDraft } = await import('../src/lib/attendee/draft');
const { inferContributions, approvedGives, withIds } = await import('../src/lib/attendee/contributions');
const { membershipFromDraft } = await import('../src/lib/attendee/account');

const typed: [string, string, string] = ['Land my first ten paying clients', 'Move into clinical informatics by spring 2026 with a hospital team', 'Finish my short story collection'];
const qs = typedFollowups(typed);
for (const i of [0, 1, 2]) { const n = qs.filter((q) => q.dream === i).length; assert.ok(n >= 1 && n <= 2, `dream ${i} has ${n} questions`); }
const fu = qs.map((q) => ({ q: q.q, a: q.dream === 2 ? 'Agents who rep literary fiction' : '', dream: q.dream }));
const syn = typedSynthesis(typed, fu);
assert.equal(syn.dreams.length, 3);
syn.dreams.forEach((d, i) => assert.equal(d.dreamIndex, i));
assert.ok(syn.dreams[2].text.includes('Agents'));
assert.ok(!syn.dreams[0].text.includes('Agents') && !syn.dreams[1].text.includes('Agents'));

const old = { ...newDraft('e1'), schema: undefined, mode: 'typed', typed: ['Grow my bakery', 'No time', 'Two wholesale accounts'] as [string, string, string], step: 'followups' as const, followups: { questions: ['x'], answers: ['y'], skipped: [false], index: 0, sourceKey: 'k' } } as unknown as ReturnType<typeof newDraft>;
const m = migrateDraft(old);
assert.deepEqual(m.typed, ['Grow my bakery', '', '']);
assert.deepEqual(m.legacyTyped?.map((x) => x.text), ['No time', 'Two wholesale accounts', 'y']);
assert.equal(m.step, 'typed');
assert.equal(m.schema, 2);
const late = migrateDraft({ ...old, step: 'account', review: { northStar: 'My saved direction', dreams: [{ id: 'saved', text: 'My carefully edited earlier dream', category: 'general', selected: true, source: 'user_edited' }], regenerations: 0, sourceKey: 'old', fallback: false } });
assert.equal(late.step, 'typed');
assert.ok(late.legacyTyped?.some((x) => x.text === 'My carefully edited earlier dream'));
assert.ok(late.legacyTyped?.some((x) => x.text === 'y'));
assert.equal(migrateDraft({ ...old, mode: 'coaching', step: 'drafting' }).step, 'drafting');
assert.equal(migrateDraft({ ...old, mode: 'coaching', step: 'account' }).step, 'background');
const longDream = 'I want to create a new learning space where parents and teachers can work together on projects that help children with disabilities gain confidence in everyday life';
assert.ok(typedSynthesis([longDream, typed[1], typed[2]], []).dreams[0].text.includes('gain confidence in everyday life'));

const inf = inferContributions('Head Nurse at Mercy Clinic, 2018 to 2024\nLed a team of 12 nurses through an EHR migration\nSkills: triage, patient education, Epic');
assert.ok(inf.items.length >= 3);
assert.equal(inferContributions('').items.length, 0);
const items = withIds(inf.items);
if(items.length===3)items.push({...items[2],id:'extra-test-give',text:'Share practical triage experience'});
items.forEach((item,i)=>{item.selected=i>0&&i<=3;});
const d = { ...newDraft('e1'), review:{northStar:'Grow my practice',dreams:syn.dreams.map(d=>({...d,selected:true})),regenerations:0,sourceKey:'test',fallback:false}, contributions: { sourceKey: 'k', items, confirmedNone: false, replaced: false, stats: inf.stats } };
const mem = membershipFromDraft(d);
assert.equal(mem.profile.gives.length, approvedGives(items).length);
assert.ok(!mem.profile.gives.some((g) => g.id === items[0].id));
assert.equal(mem.profile.givesStatus, 'ready');
assert.throws(()=>membershipFromDraft(newDraft('e1')),/Pick your 3 Dreams/);
assert.throws(()=>membershipFromDraft({...d,contributions:{...d.contributions,items:items.map((item,i)=>({...item,selected:i<2}))}}),/Pick your 3 Gives/);
console.log('onboarding rules: all checks passed');
