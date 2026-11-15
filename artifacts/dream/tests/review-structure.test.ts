// Regression checks for exactly three dreams, the structured background review, and step gating. Run from artifacts/dream:
//   $(ls -d ../../node_modules/.pnpm/esbuild@*/node_modules/esbuild/bin/esbuild | head -1) tests/review-structure.test.ts --bundle --platform=node --format=esm --alias:@=./src --outfile=/tmp/t2.mjs && node /tmp/t2.mjs
import assert from 'node:assert/strict';
const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } } as Storage;
const { typedSynthesis, previewCoachingSynthesis, blankDreams } = await import('../src/lib/attendee/drafting');
const { migrateDraft, newDraft } = await import('../src/lib/attendee/draft');
const { membershipFromDraft } = await import('../src/lib/attendee/account');
const { selectionState, gateStep, structureReady, approvedStructureText } = await import('../src/lib/attendee/selection');
const { organize, structuredText, structureProblem, OTHER } = await import('../src/lib/attendee/structure');
const { sourceKeyOf, inferContributions, withIds } = await import('../src/lib/attendee/contributions');
type D = ReturnType<typeof newDraft>;

// Suggestions start unchecked: typed (one per dream, no padding), coaching, fallback.
const typed: [string, string, string] = ['Land my first ten paying clients', 'Move into clinical informatics by spring 2026', 'Finish my short story collection'];
const syn = typedSynthesis(typed, []);
assert.equal(syn.dreams.length, 3);
assert.ok(syn.dreams.every((d) => !d.selected));
for (const v of [0, 1, 2]) {
  const co = await previewCoachingSynthesis({ situation: ['grow'], hardest: ['customers', 'time'], progress: ['customer'], people: ['done', 'peers'], other: '' }, v);
  assert.ok(co.dreams.length >= 3 && co.dreams.length <= 5 && co.dreams.every((d) => !d.selected));
}
assert.ok(blankDreams().every((d) => !d.selected));

// Exactly three save intact; all other counts are blocked.
const mkDream = (i: number, selected = true) => ({ id: `d${i}`, text: `Dream number ${i}`, category: 'general' as const, source: 'user_added' as const, selected });
const giveFixture=inferContributions('Head Nurse at Mercy Clinic, 2018 to 2024\nLed a team of 12 nurses through an EHR migration\nSkills: triage, patient education, Epic');
const withDreams = (n: number, extra: Partial<D['review'] & object> = {}): D => ({ ...newDraft('e1'), mode: 'typed', contributions:{sourceKey:'test',items:withIds(giveFixture.items).slice(0,3).map(item=>({...item,selected:true})),confirmedNone:false,replaced:false,stats:giveFixture.stats}, review: { northStar: 'Grow the studio', dreams: [...Array.from({ length: n }, (_, i) => mkDream(i)), mkDream(99, false)], regenerations: 0, sourceKey: 'k', fallback: false, selectionPolicy: 2, ...extra } });
for (const n of [3]) {
  const d = withDreams(n);
  assert.equal(selectionState(d.review!).valid, true, `${n} valid`);
  const mem = membershipFromDraft(d);
  assert.equal(mem.profile.dreams.length, n, `${n} saved intact`);
  assert.deepEqual(mem.profile.dreams.map((x) => x.text), Array.from({ length: n }, (_, i) => `Dream number ${i}`));
}
for (const n of [0, 1, 2, 4, 5, 6]) assert.equal(selectionState(withDreams(n).review!).valid, false, `${n} blocked`);
assert.equal(selectionState(withDreams(6).review!).tone, 'over');
assert.equal(selectionState(withDreams(2).review!).tone, 'under');
const blank = withDreams(3);
blank.review!.dreams[0].text = '  ';
assert.equal(selectionState(blank.review!).tone, 'blank');
assert.equal(selectionState({ ...withDreams(3).review!, northStar: ' ' }).valid, false);

// Legacy auto-selected review drafts are unchecked once, text kept, notice shown; later choices persist.
const legacy = migrateDraft({ ...newDraft('e1'), mode: 'coaching', step: 'review', review: { northStar: 'Old star', dreams: [mkDream(1), mkDream(2), { ...mkDream(3), text: 'My edited words' }], regenerations: 1, sourceKey: 'k', fallback: false } });
assert.ok(legacy.review!.dreams.every((d) => !d.selected));
assert.deepEqual(legacy.review!.dreams.map((d) => d.text), ['Dream number 1', 'Dream number 2', 'My edited words']);
assert.equal(legacy.review!.policyNotice, true);
assert.equal(legacy.review!.selectionPolicy, 2);
const chosen = { ...legacy, review: { ...legacy.review!, dreams: legacy.review!.dreams.map((d) => ({ ...d, selected: true })) } };
assert.ok(migrateDraft(chosen).review!.dreams.every((d) => d.selected), 'explicit choices survive reload');

// Organizer keeps every word: one giant paragraph, formatted resume, arbitrary text.
const words = (s: string) => s.split(/\s+/).map((w) => w.replace(/^[•\-*]+/, '')).filter((w) => w && !/^[•\-*]$/.test(w));
const covers = (raw: string, heads: string[] = []) => {
  const out = organize(raw);
  const all = out.flatMap((s) => [s.title, ...s.items.map((i) => i.text)]).join(' ');
  for (const w of words(raw)) if (!heads.includes(w.replace(/:$/, ''))) assert.ok(all.includes(w), `kept "${w}"`);
  return out;
};
const giant = 'I am a pediatric nurse who wants to move into health tech, not management. Head Nurse at Mercy Clinic, 2018 to 2024. Led a team of 12 nurses through an EHR migration across 3 sites. Bachelor of Science in Nursing, University of Michigan. I never worked in sales. Skills: triage, patient education, Epic. Volunteer at the Ann Arbor free clinic on weekends and I hope to start a parent support group in 2026.';
const g = covers(giant, ['Skills']);
assert.ok(g.some((s) => s.title === 'Experience'));
assert.ok(g.some((s) => s.title === 'Education'));
assert.ok(g.some((s) => s.title === 'Skills' && s.items.some((i) => i.text.includes('Epic'))));
assert.ok(g.flatMap((s) => s.items).some((i) => i.text.includes('never worked in sales')), 'negation kept');
assert.ok(g.flatMap((s) => s.items).some((i) => i.text.includes('hope to start a parent support group in 2026')), 'aspiration kept');
const formatted = 'About\nCommunity organizer in Detroit.\nExperience\nProgram Lead, Eastside Youth Fund\n2020 - present\n• Raised $412,000 from 9 local funders\nSkills\nGrant writing, Spanish\nEducation\nWayne State University, BA';
const f = covers(formatted, ['About', 'Experience', 'Skills', 'Education']);
assert.deepEqual(f.map((s) => s.title), ['Overview', 'Experience', 'Skills', 'Education']);
assert.ok(f[1].items.some((i) => i.text.includes('$412,000')));
const odd = covers('Grandma taught me to bake. Weekend market stall since forever. Ask me about sourdough!');
assert.ok(odd.every((s) => s.title === OTHER || s.title === 'Overview' || s.title === 'Experience'));
assert.ok(odd.some((s) => s.title === OTHER), 'unclear text lands in Other details');
assert.equal(organize('').length, 0);

// Empty or invalid structure blocks.
assert.ok(structureProblem([]));
assert.ok(structureProblem([{ id: 'a', title: '', items: [{ id: 'b', text: 'x'.repeat(100) }] }]));
assert.equal(structureProblem(f), null);

// Gating: review -> background -> structure -> links -> contributions -> how -> account.
const src = formatted + '\nLed weekly volunteer trainings for 40 tutors';
const base: D = { ...withDreams(3), contributions:undefined, sourceText: src };
assert.equal(gateStep({ ...base, step: 'account', review: withDreams(6).review }), 'review');
assert.equal(gateStep({ ...base, step: 'links', sourceText: 'short' }), 'background');
assert.equal(gateStep({ ...base, step: 'links' }), 'structure');
const approved: D = { ...base, structure: { sourceKey: sourceKeyOf(src), sections: organize(src), approved: true, edited: false } };
assert.ok(structureReady(approved));
assert.equal(gateStep({ ...approved, step: 'links' }), null);
assert.equal(gateStep({ ...approved, step: 'account' }), 'contributions');
const text = approvedStructureText(approved);
const inf = inferContributions(text);
const done: D = { ...approved, step: 'account', contributions: { sourceKey: sourceKeyOf(text), items: withIds(inf.items).map((item,i)=>({...item,selected:i<3})), confirmedNone: false, replaced: false, stats: inf.stats } };
assert.equal(gateStep(done), null);
// Raw source change invalidates approval and downstream contributions.
const changed: D = { ...done, sourceText: src + '\nMentor for first-time grant writers' };
assert.equal(structureReady(changed), false);
assert.equal(gateStep(changed), 'structure');
// Editing the approved overview invalidates stale contributions.
const edited: D = { ...done, structure: { ...done.structure!, sections: [...done.structure!.sections, { id: 'n', title: 'Projects', items: [{ id: 'p', text: 'Built a tutoring schedule app used by 3 schools' }] }] } };
assert.equal(gateStep(edited), 'contributions');
assert.ok(structuredText(edited.structure!.sections).includes('tutoring schedule app'));

// Private text never reaches the saved profile.
const mem = JSON.stringify(membershipFromDraft(done));
assert.ok(!mem.includes('Raised $412,000') && !mem.includes('Wayne State'));
assert.ok(inferContributions('Senior Product Designer at Harbor Studio.').items.every((x) => !x.text.includes('Studio. actually')));
console.log('review + structure rules: all checks passed');
