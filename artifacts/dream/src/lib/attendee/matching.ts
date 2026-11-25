// Local relevance over the sample attendee pool. Only pairs with shared topical evidence surface.
import { people } from '@/data/people';
import { ME_ID } from '@/data/people';
import type { Person } from '@/data/types';
import type { Membership, Topic } from './types';
import { clip, lowerFirst, tokens, topicsOf, upperFirst } from './text';
import { colivingDemo } from '../runtime-mode';
import { colivingMatches, colivingStories } from '@/data/coliving';

export type Direction = 'help-you' | 'help-other';

export interface LocalMatch {
  id: string;
  person: Person;
  direction: Direction;
  strength: 'Strong' | 'Good';
  score: number;
  mine: string;
  theirs: string;
  topic: Topic;
  explanation: string;
  createdAt: string;
  intro?: {
    accepted: boolean;
    declined: boolean;
    unlocked: boolean;
    email: string | null;
    links: Record<string, string>;
    mailto: string | null;
    conversationId?:string|null;
    hasMessages?:boolean;
    reciprocal?:boolean;
  };
}

function overlap(a: string, b: string) {
  const tb = new Set(tokens(b));
  const words = Array.from(new Set(tokens(a).filter((w) => tb.has(w))));
  const tp = topicsOf(b);
  const topics = topicsOf(a).filter((t) => tp.includes(t));
  return { words, topics, score: words.length * 2 + topics.length * 1.5 };
}

export function displayName(name: string): string {
  const [f, l] = name.split(' ');
  return l ? `${f} ${l[0]}.` : f;
}

export function introMailto(row:{unlocked:boolean;email:string|null;host:string}):string|null {
  return row.unlocked&&row.email?`mailto:${encodeURIComponent(row.email)}?subject=${encodeURIComponent(`${row.host} introduced us on Dream`)}`:null;
}

export function matchId(accountId: string, personId: string) {
  return `lm-${accountId}-${personId}`;
}

export function computeMatches(accountId: string, m: Membership): LocalMatch[] {
  if(colivingDemo){
    return colivingMatches.filter(x=>x.eventId===m.eventId&&x.status==='accepted'&&(x.aId===ME_ID||x.bId===ME_ID)).map(x=>{
      const mine=x.aId===ME_ID,other=people.find(p=>p.id===(mine?x.bId:x.aId))!,story=colivingStories[x.id];
      return {id:x.id,person:other,direction:mine?'help-you' as const:'help-other' as const,strength:'Good' as const,score:x.score/10,
        mine:mine?m.profile.dreams[story.dreamIndex]?.text??'':m.profile.gives[story.giveIndex]?.text??'',
        theirs:mine?other.giveEntries?.[story.giveIndex]??other.give:other.dreamEntries?.[story.dreamIndex]??other.dream,
        topic:'community' as Topic,explanation:x.reason,createdAt:x.createdAt};
    });
  }
  const p = m.profile;
  const dreams = p.dreams.filter((d) => d.text.trim());
  const gives = p.gives.filter((g) => g.text.trim());
  const out: LocalMatch[] = [];
  const base = new Date(p.updatedAt).getTime();
  for (const person of people) {
    if (person.id === ME_ID || person.status !== 'network' || !person.eventIds.includes(m.eventId) || m.dismissed.includes(person.id)) continue;
    const theirGive = `${person.give} ${person.giveShort}`;
    const theirDream = `${person.trying} ${person.help} ${person.dreamShort}`;
    let best: { dir: Direction; mine: string; theirs: string; o: ReturnType<typeof overlap> } | null = null;
    for (const d of dreams) {
      const o = overlap(d.text, theirGive);
      if (!best || o.score > best.o.score) best = { dir: 'help-you', mine: d.text, theirs: person.give, o };
    }
    for (const g of gives) {
      const o = overlap(g.text, theirDream);
      if (!best || o.score > best.o.score) best = { dir: 'help-other', mine: g.text, theirs: person.dream, o };
    }
    if (!best || best.o.words.length + best.o.topics.length === 0) continue;
    const topic = best.o.topics[0] ?? topicsOf(best.theirs)[0] ?? 'general';
    const penalty = m.dismissedTopics.filter((t) => t === topic).length * 2;
    const score = best.o.score - penalty;
    if (score < 3) continue;
    const first = person.name.split(' ')[0];
    const why = best.o.words.length ? `, especially around ${best.o.words.slice(0, 2).join(' and ')}` : '';
    const explanation =
      best.dir === 'help-you'
        ? `${first} ${person.giveShort}. That lines up with your dream to ${lowerFirst(clip(best.mine, 14))}${why}. A short conversation would tell you quickly whether their experience fits where you are now.`
        : `${first} is working on ${person.dreamShort}. One of your gives, "${clip(best.mine, 12)}", speaks to that${why}. Nothing is owed back; this is a chance to be useful.`;
    out.push({ id: matchId(accountId, person.id), person, direction: best.dir, strength: score >= 6 ? 'Strong' : 'Good', score, mine: best.mine, theirs: best.theirs, topic, explanation, createdAt: '' });
  }
  return out
    .sort((a, b) => b.score - a.score || a.person.id.localeCompare(b.person.id))
    .slice(0, 12)
    .map((x, i) => ({ ...x, createdAt: new Date(base - i * 7 * 60e3).toISOString() }));
}

export function summaryLine(x: LocalMatch): string {
  if (x.intro) return `${x.mine} · ${x.explanation}`;
  const first = x.person.name.split(' ')[0];
  return x.direction === 'help-you' ? `${first} can help with: ${upperFirst(clip(x.mine, 9))}` : `You can help ${first} with: ${upperFirst(x.person.dreamShort)}`;
}
