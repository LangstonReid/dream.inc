import { NOW } from './rng';
import { colivingDemo } from '@/lib/runtime-mode';
import { colivingMatches } from './coliving';
import { ME_ID, people, peopleById } from './people';
import type { Match, MatchStatus, Person } from './types';
import {tokens,topicsOf} from '@/lib/attendee/text';

// Only fictional seed text is cached. New/private profile text is analysed
// normally, never retained here. Reusing this pure analysis does not change
// pair ordering, scores, reasons or seeded introduction IDs.
const seedTexts = new Set(people.flatMap(person => [person.dream, person.give]));
const seedEvidence = new Map<string, { words: Set<string>; topics: ReturnType<typeof topicsOf> }>();
function textEvidence(text: string) {
  const cached = seedEvidence.get(text);
  if (cached) return cached;
  const evidence = { words: new Set(tokens(text)), topics: topicsOf(text) };
  if (seedTexts.has(text)) seedEvidence.set(text, evidence);
  return evidence;
}

export function relevance(a:Pick<Person,'dream'|'give'>,b:Pick<Person,'dream'|'give'>) {
  const direction=(dream:string,give:string)=>{
    const wanted=textEvidence(dream),offered=textEvidence(give);
    const words=[...wanted.words].filter(w=>offered.words.has(w)).sort();
    const topics=wanted.topics.filter(t=>offered.topics.includes(t));
    return {score:Math.min(98,words.length*12+topics.length*20),words,topics};
  };
  const ab=direction(a.dream,b.give),ba=direction(b.dream,a.give);
  return ab.score>=ba.score?{...ab,direction:'ab' as const}:{...ba,direction:'ba' as const};
}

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
  const evidence=relevance(a,b);
  const score=evidence.score;
  if(!score)return false;
  out.push({
    id: `m${String(out.length + 1).padStart(3, '0')}`,
    eventId: ev,
    aId: a.id,
    bId: b.id,
    score,
    reason: `${evidence.direction==='ab'?buildReason(a,b):buildReason(b,a)}. Shared relevance: ${[...evidence.words.slice(0,3),...evidence.topics.slice(0,2)].join(', ')}`,
    status,
    createdAt: new Date(NOW - hoursAgo * 3600e3).toISOString(),
    filled: false,
  });
  return true;
}

const me = peopleById[ME_ID];
const candidates = people
  .filter((p) => p.id !== ME_ID && p.status === 'network' && shared(me, p))
  .sort((a,b)=>relevance(me,b).score-relevance(me,a).score||a.id.localeCompare(b.id));

candidates.slice(0, 24).forEach((p, i) => {
  add(me, p, 'accepted', i < 5 ? 3 + i * 9 : 60 + i * 14);
});

const others = people.filter((p) => p.id !== ME_ID && p.status !== 'invited');
const pairs=others.flatMap((a,i)=>others.slice(i+1).filter(b=>shared(a,b)).map(b=>({a,b,score:relevance(a,b).score})))
  .filter(p=>p.score>0).sort((a,b)=>b.score-a.score||a.a.id.localeCompare(b.a.id)||a.b.id.localeCompare(b.b.id));
for(const {a,b} of pairs){if(out.length>=200)break;add(a,b,'pending',out.length+1);}

export const matches: Match[] = colivingDemo ? colivingMatches : out;
