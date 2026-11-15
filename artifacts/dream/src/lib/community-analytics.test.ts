import assert from 'node:assert/strict';
import test from 'node:test';
import { computeCommunityMetrics, DAY, emptyAnalytics, type AnalyticsRange } from './community-analytics';
import { anonymousSnapshot, createImpactReport } from './impact-report';
import type { StoreState } from './store';
import type { LocalAccount, Membership } from './attendee/types';
import type { DreamEvent } from '@/data/types';

const now = Date.parse('2026-11-15T12:00:00Z');
const iso = (days: number) => new Date(now - days * DAY).toISOString();
const event: DreamEvent = {
  id: 'analytics-test', token: 'analytics-test', name: 'Test community', host: 'Host',
  hostLine: '', kind: 'Dinner', logoText: 'TC', accent: '#1F6B66', dateLabel: 'November 10',
  location: 'Online', strictness: 60, attendeeLabel: 'people', giveCategories: [], active: true,
  dreamExamples: [], createdAt: iso(10), startsAt: iso(5),
};
function membership(eventId: string, id: string): Membership {
  return {
    eventId, completedAt: iso(4), mode: 'typed', dismissed: [], dismissedTopics: [], accepted: {},
    profile: {
      northStar: '', dreams: [{ id: `dream-${id}`, text: 'Find my first paying customers', category: 'customers', source: 'user_added' }],
      gives: [{ id: `give-${id}`, text: 'I can offer product design help', category: 'product', source: 'user_added' }],
      givesStatus: 'ready', givesBannerSeen: false, linkedin: '', resume: null,
      links: { instagram: '', website: '', youtube: '' }, visibility: { linkedin: false, instagram: false, website: false, youtube: false },
      raw: { mode: 'typed' }, updatedAt: iso(4),
    },
  };
}
function account(id: string): LocalAccount {
  return {
    id, firstName: id === 'a' ? 'Ada' : 'Bea', lastName: 'Private', email: `${id}@example.com`,
    method: 'email', googleConnected: false, createdAt: iso(4), notify: { newMatch: false, newMessage: false },
    memberships: [membership(event.id, id)], activeEventId: event.id, threadIds: ['analytics-thread'],
  };
}
function fixture(): StoreState {
  return {
    role: 'organizer', me: { name: '', bio: '', trying: '', help: '', giveCategory: 'Advice', giveText: '', phone: '', notify: { text: false, email: false, digest: false }, onboarded: false },
    saved: [], passed: [], reported: [], sent: {}, readThreads: [], matchStatus: {},
    extraMatches: [{ id: 'analytics-match', eventId: event.id, aId: 'acct:a', bId: 'acct:b', score: 90, reason: 'PRIVATE reason', status: 'accepted', createdAt: iso(3), filled: false }],
    extraThreads: [{ id: 'analytics-thread', matchId: 'analytics-match', personId: 'acct:b', unread: false, messages: [
      { id: '1', from: 'me', text: 'PRIVATE message one', at: iso(2) },
      { id: '2', from: 'them', text: 'PRIVATE message two', at: iso(2) },
      { id: '3', from: 'me', text: 'PRIVATE message three', at: iso(1) },
    ] }],
    createdEvents: [event], eventPatches: {}, organizationBrandDefaults: {}, eventBrandingEnabled: {}, eventBrandOverrides: {}, brandHistory: {}, brandFeatureInterests: [],
    runsUsed: {}, plan: 'community', planChangedAt: null, manual: [], inviteEventId: null, joinedEvents: [],
    attendee: { sessionId: null, accounts: { a: account('a'), b: account('b') } },
    dreamCheckins: { [`a:${event.id}:dream-a`]: { status: 'in_progress', at: iso(1), promptedAt: iso(1), source: 'self_report' } },
    analytics: emptyAnalytics(),
  };
}
test('uses people, not pairs, for matched and talking counts', () => {
  const metrics = computeCommunityMetrics(fixture(), event.id, 'all', now);
  assert.deepEqual([metrics.joined, metrics.shared, metrics.matched, metrics.accepted, metrics.talking, metrics.gotHelp], [2, 2, 2, 2, 2, 1]);
  assert.equal(metrics.matchesMade, 1);
  assert.equal(metrics.activity.reduce((n, row) => n + row.messages, 0), 3);
  assert.ok(!JSON.stringify(metrics).includes('PRIVATE message'));
});
test('three messages from just one side are not a real conversation', () => {
  const state = fixture();
  state.extraThreads[0].messages.forEach((message) => { message.from = 'me'; });
  assert.equal(computeCommunityMetrics(state, event.id, 'all', now).talking, 0);
});
test('applies selected windows consistently and handles no people', () => {
  const state = fixture();
  for (const range of ['night', 'month', 'all'] as AnalyticsRange[]) {
    const metrics = computeCommunityMetrics(state, event.id, range, now);
    assert.equal(metrics.joined, range === 'night' ? 0 : 2);
    assert.equal(metrics.talking, range === 'night' ? 0 : 2);
  }
  const empty = computeCommunityMetrics(state, 'missing-event', 'all', now);
  assert.equal(empty.joined, 0); assert.equal(empty.categories.length, 0);
  assert.ok(Number.isFinite(Date.parse(empty.end)));
});
test('counts self-reported progress, not mere accepted introductions', () => {
  const state = fixture(); state.dreamCheckins = {};
  assert.equal(computeCommunityMetrics(state, event.id, 'all', now).gotHelp, 0);
});
test('public snapshots exclude all member identifiers, texts, and action data', () => {
  const state = fixture();
  const snapshot = anonymousSnapshot(computeCommunityMetrics(state, event.id, 'all', now));
  const serialized = JSON.stringify(snapshot);
  for (const privateText of ['Ada', 'Bea', 'Private', 'acct:', 'example.com', 'PRIVATE', 'Find my first paying customers']) {
    assert.ok(!serialized.includes(privateText), `leaked ${privateText}`);
  }
  assert.equal(snapshot.joined, 2);
  assert.equal(snapshot.dreamThemes[0].count, 2);
});
test('organization totals count each person and unchanged dream once', () => {
  const state = fixture();
  state.createdEvents.push({ ...event, id: 'second-test', token: 'second-test' });
  for (const member of Object.values(state.attendee.accounts)) member.memberships.push(membership('second-test', member.id));
  const all = computeCommunityMetrics(state, undefined, 'all', now);
  assert.equal(all.stages[0].people.filter((person) => person.id.startsWith('acct:')).length, 2);
  assert.equal(all.dreams.filter((dream) => dream.personId.startsWith('acct:')).length, 2);
});
test('handled nudges stay hidden for seven days, then return', () => {
  const state = fixture();
  state.extraMatches = [];
  const before = computeCommunityMetrics(state, event.id, 'all', now);
  const item = before.attention[0];
  assert.ok(item);
  state.analytics.actions[item.id] = iso(1);
  assert.ok(!computeCommunityMetrics(state, event.id, 'all', now).attention.some((row) => row.id === item.id));
  state.analytics.actions[item.id] = iso(8);
  assert.ok(computeCommunityMetrics(state, event.id, 'all', now).attention.some((row) => row.id === item.id));
});
test('impact report creates two PDF pages without member lists or message contents', async () => {
  const metrics = computeCommunityMetrics(fixture(), event.id, 'all', now);
  const pdf = await createImpactReport(metrics, { name: event.name, host: event.host, dateLabel: event.dateLabel, primary: event.accent, accent: '#234567' });
  assert.equal(pdf.getNumberOfPages(), 2);
  const raw = pdf.output();
  assert.ok(raw.startsWith('%PDF'));
  assert.ok(raw.includes('Community impact'));
  assert.ok(!raw.includes('PRIVATE message'));
  assert.ok(!raw.includes('Ada'));
  assert.ok(!raw.includes('Bea'));
  assert.ok(!raw.includes('Find my first paying customers'));
});
