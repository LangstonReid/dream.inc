import { mulberry32, NOW } from './rng';
import { ME_ID, people, peopleById } from './people';
import type { Match, MatchStatus, Person } from './types';

const rand = mulberry32(42);

export function buildReason(viewer: Pick<Person, 'dreamShort'>, other: Pick<Person, 'giveShort'>): string {
  return `${viewer.dreamShort}, with someone who ${other.giveShort}`;
}

function shared(a: Person, b: Person): string | undefined {
  return a.eventIds.find((e) => b.eventIds.includes(e));
}

const out: Match[] = [];
const seen = new Set<string>();

function add(a: Person, b: Person, status: MatchStatus, hoursAgo: number) {
  const key = [a.id, b.id].sort().join(':');
  const ev = shared(a, b);
  if (seen.has(key) || !ev || a.id === b.id) return false;
  seen.add(key);
  const score = 50 + Math.floor(rand() * 49);
  out.push({
    id: `m${String(out.length + 1).padStart(3, '0')}`,
    eventId: ev,
    aId: a.id,
    bId: b.id,
    score,
    reason: buildReason(a, b),
    status,
    createdAt: new Date(NOW - hoursAgo * 3600e3).toISOString(),
    filled: score < 62 && rand() < 0.5,
  });
  return true;
}

const me = peopleById[ME_ID];
const candidates = people
  .filter((p) => p.id !== ME_ID && p.status === 'network' && shared(me, p))
  .sort(() => rand() - 0.5);

// Lead the sample feed with offers that directly answer the sample member's Dream.
candidates.sort((a, b) => Number(b.give.toLowerCase().includes('dental')) - Number(a.give.toLowerCase().includes('dental')));

candidates.slice(0, 24).forEach((p, i) => {
  add(me, p, 'accepted', i < 5 ? 3 + i * 9 : 60 + i * 14);
});

const others = people.filter((p) => p.id !== ME_ID && p.status !== 'invited');
let guard = 0;
while (out.length < 200 && guard < 20000) {
  guard++;
  const a = others[Math.floor(rand() * others.length)];
  const b = others[Math.floor(rand() * others.length)];
  const r = rand();
  const status: MatchStatus = r < 0.38 ? 'pending' : r < 0.74 ? 'accepted' : r < 0.9 ? 'skipped' : 'archived';
  add(a, b, status, Math.floor(rand() * 13 * 24) + 1);
}

export const matches: Match[] = out;
