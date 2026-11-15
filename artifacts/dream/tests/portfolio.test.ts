// Pure checks: 3-give minimum, cross-event matches, dedup, outcomes, legacy defaults. Run from artifacts/dream:
//   $(ls -d ../../node_modules/.pnpm/esbuild@*/node_modules/esbuild/bin/esbuild | head -1) tests/portfolio.test.ts --bundle --platform=node --format=esm --alias:@=./src --outfile=/tmp/p.mjs && node /tmp/p.mjs
import assert from 'node:assert/strict';
const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } } as Storage;
const { givesState, MIN_GIVES } = await import('../src/lib/attendee/selection');
const { computeMatches } = await import('../src/lib/attendee/matching');
const P = await import('../src/lib/attendee/portfolio');
const { people, ME_ID } = await import('../src/data/people');
import type { LocalAccount } from '../src/lib/attendee/types';
import type { DraftGive, Membership } from '../src/lib/attendee/types';

// Exactly three gives; blanks and unchecked items do not count.
const gv = (text: string, selected = true): DraftGive => ({ id: Math.random().toString(36), text, evidence: '', selected, source: 'user_added' });
assert.equal(MIN_GIVES, 3);
assert.equal(givesState([gv('a'), gv('b')]).valid, false);
assert.equal(givesState([gv('a'), gv('b')]).remaining, 1);
assert.equal(givesState([gv('a'), gv('b'), gv('  ')]).valid, false);
assert.equal(givesState([gv('a'), gv('b'), gv('c', false)]).valid, false);
assert.equal(givesState([gv('a'), gv('b'), gv('c')]).valid, true);
assert.equal(givesState(Array.from({ length: 12 }, (_, i) => gv(`g${i}`))).valid, false);
assert.equal(givesState(undefined).remaining, 3);

// Memberships built from real sample people so matches exist in two events.
const dual = people.find((p) => p.id !== ME_ID && p.status === 'network' && p.eventIds.includes('e1'))!;
// Give this in-memory test fixture a second event; the shipped sample pool has no shared network attendee.
const originalEvents = [...dual.eventIds];
dual.eventIds = [...new Set([...dual.eventIds, 'e3'])];
const e2p = people.find((p) => p.eventIds.includes('e2') && p.status === 'network')!;
const mk = (eventId: string, dream: string, give: string): Membership => ({
  eventId, completedAt: '2025-01-01T00:00:00.000Z', mode: 'typed', dismissed: [], dismissedTopics: [], accepted: {},
  profile: { northStar: 'n', dreams: [{ id: 'd' + eventId, text: dream, category: 'general', source: 'user_added' }], gives: [{ id: 'g' + eventId, text: give, category: 'general', source: 'user_added' }], givesStatus: 'ready', givesBannerSeen: false, linkedin: '', resume: null, links: { instagram: '', website: '', youtube: '' }, visibility: { linkedin: false, instagram: false, website: false, youtube: false }, raw: { mode: 'typed' }, updatedAt: '2025-01-01T00:00:00.000Z' },
});
const dualText = `${dual.give} ${dual.giveShort}`;
const e2Text = `${e2p.give} ${e2p.giveShort}`;
const acct = { id: 'A', activeEventId: 'e1', memberships: [mk('e1', dualText, dual.dream), mk('e2', e2Text, e2p.dream), mk('e3', dualText, dual.dream)] };

const all = P.computeAccountMatches(acct);
const evs = new Set(all.flatMap((x) => x.contexts.map((c) => c.eventId)));
assert.ok(evs.has('e1') && evs.has('e2'), 'aggregates across memberships');
// activeEventId does not change the list.
assert.deepEqual(P.computeAccountMatches({ ...acct, activeEventId: 'e2' } as typeof acct).map((x) => x.key), all.map((x) => x.key));
// Dedup: one entry per person; shared person keeps both contexts.
assert.equal(new Set(all.map((x) => x.personId)).size, all.length);
const inEvents = acct.memberships.filter((m) => computeMatches('A', m).some((x) => x.person.id === dual.id)).map((m) => m.eventId).sort();
const d = all.find((x) => x.personId === dual.id);
assert.equal(d ? d.contexts.map((c) => c.eventId).sort().join() : '', inEvents.join());
// Shared person surfaces once with every shared context, best score first.
const shared = all.find((x) => x.contexts.length > 1);
assert.ok(shared, 'fixture must exercise a person shared across multiple matched events');
assert.ok(shared.contexts.every((c) => c.match.score <= shared.best.match.score));
// Legacy route ids resolve.
assert.equal(P.personFromRouteId('A', `lm-A-${dual.id}`), dual.id);
assert.equal(P.personFromRouteId('A', dual.id), dual.id);

// Dismissal is per membership and does not hide other events' matches.
const dismissed = { ...acct, memberships: acct.memberships.map((m) => (m.eventId === 'e1' ? { ...m, dismissed: [dual.id] } : m)) };
const afterDismiss = P.computeAccountMatches(dismissed);
assert.ok(afterDismiss.some((x) => x.contexts.some((c) => c.eventId === 'e2')));
assert.ok(!afterDismiss.some((x) => x.personId === dual.id && x.contexts.some((c) => c.eventId === 'e1')));

// Accepted threads persist per membership; second event reuses the same thread.
const accepted = { ...acct, memberships: acct.memberships.map((m) => (m.eventId === 'e1' ? { ...m, accepted: { [dual.id]: 'tx-A-1' } } : m)) };
assert.equal(P.threadFor(accepted, dual.id), 'tx-A-1');
assert.equal(P.threadFor(acct, dual.id), undefined);
const crossEvent = { ...acct, memberships: acct.memberships.map((m) => m.eventId === 'e2' ? { ...m, accepted: { [e2p.id]: 'thread-e2' } } : m) };
const intro = P.introductionForThread(crossEvent as LocalAccount, 'thread-e2', e2p, 'e2');
const secondMatch = computeMatches('A', crossEvent.memberships[1]).find((m) => m.person.id === e2p.id)!;
assert.ok(intro.includes(secondMatch.mine), 'intro must use the accepted thread event, not activeEventId');
assert.ok(!intro.includes("I'm find"), 'imperative dreams must not produce broken intro grammar');

// Legacy memberships without outcomes load with zero outcomes.
const legacy = mk('e1', 'x', 'y');
delete (legacy as Partial<Membership>).outcomes;
assert.deepEqual(P.outcomesOf(legacy), []);

// Progress: distinct dreams, not people or accepts.
const prog0 = P.computeProgress(acct);
assert.equal(prog0.events, 3);
assert.equal(prog0.dreams, 2, 'same dream text in e1 and e3 counts once');
assert.equal(prog0.dreamsAchieved, 0);
assert.equal(prog0.othersHelped, 0);
assert.ok(prog0.dreamsWithMatches <= prog0.dreams);
const hy = computeMatches('A', acct.memberships[0]).filter((x) => x.direction === 'help-you');
if (hy.length) assert.ok(prog0.dreamsWithMatches >= 1);

// Outcomes: toggle on/off, dedup across memberships.
let m1 = P.toggleOutcome(acct.memberships[0], { kind: 'dream-achieved', personId: 'p1', dreamText: dualText });
let m3 = P.toggleOutcome(acct.memberships[2], { kind: 'dream-achieved', personId: 'p2', dreamText: ` ${dualText.toUpperCase()} ` });
m1 = P.toggleOutcome(m1, { kind: 'helped-other', personId: 'p1', dreamText: 'Their dream' });
m3 = P.toggleOutcome(m3, { kind: 'helped-other', personId: 'p1', dreamText: 'their dream' });
m3 = P.toggleOutcome(m3, { kind: 'helped-other', personId: 'p9', dreamText: 'their dream' });
let prog = P.computeProgress({ ...acct, memberships: [m1, acct.memberships[1], m3] });
assert.equal(prog.dreamsAchieved, 1);
assert.equal(prog.othersHelped, 2);
m3 = P.toggleOutcome(m3, { kind: 'helped-other', personId: 'p9', dreamText: 'their dream' });
assert.equal(P.hasOutcome(m3, 'helped-other', 'p9', 'their dream'), false);
prog = P.computeProgress({ ...acct, memberships: [m1, acct.memberships[1], m3] });
assert.equal(prog.othersHelped, 1);
assert.equal(P.nextMilestone(0), 1);
assert.equal(P.nextMilestone(3), 5);
assert.equal(P.nextMilestone(10), null);
// Re-onboarding may replace profile text, but must never erase recorded progress.
const { finalizeDraft } = await import('../src/lib/attendee/account');
const { newDraft } = await import('../src/lib/attendee/draft');
const existing = { ...acct, memberships: [m1] };
const state = { attendee: { accounts: { A: existing }, sessionId: 'A' } };
const replacementDraft=newDraft('e1');
replacementDraft.review={northStar:'Grow my practice',dreams:Array.from({length:3},(_,i)=>({id:`replacement-d${i}`,text:`A specific replacement dream ${i}`,category:'general',source:'user_added',selected:true})),regenerations:0,sourceKey:'test',fallback:false};
const contributionTools=await import('../src/lib/attendee/contributions');
const replacementInf=contributionTools.inferContributions('Head Nurse at Mercy Clinic, 2018 to 2024\nLed a team of 12 nurses through an EHR migration\nSkills: triage, patient education, Epic');
replacementDraft.contributions={sourceKey:'test',items:contributionTools.withIds(replacementInf.items).slice(0,3).map(item=>({...item,selected:true})),confirmedNone:false,replaced:false,stats:replacementInf.stats};
const replacement = finalizeDraft(state as never, replacementDraft, { existingId: 'A', overwrite: true, googleConnected: false });
assert.deepEqual(replacement.next.attendee.accounts.A.memberships[0].outcomes, m1.outcomes);
dual.eventIds = originalEvents;
console.log('portfolio rules: all checks passed');
