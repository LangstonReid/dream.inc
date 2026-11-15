// Whole-account views over every joined membership: cross-event matches and self-reported progress.
import type { LocalAccount, Membership, Outcome, OutcomeKind } from './types';
import { computeMatches, type LocalMatch } from './matching';
import type { Person } from '@/data/types';
import { liveEnabled } from '@/lib/live/client';

export interface MatchContext {
  eventId: string;
  match: LocalMatch;
}

/** One person, best suggestion first, with every event where they surfaced for this account. */
export interface AccountMatch {
  key: string;
  personId: string;
  best: MatchContext;
  contexts: MatchContext[];
}

export const norm = (t: string) => t.trim().toLowerCase().replace(/\s+/g, ' ');

/** Matches across ALL memberships, independent of activeEventId. Deduped by person; best score wins. */
export function computeAccountMatches(account: Pick<LocalAccount, 'id' | 'memberships'>): AccountMatch[] {
  if (liveEnabled) return [];
  const byPerson = new Map<string, MatchContext[]>();
  for (const m of account.memberships) {
    for (const match of computeMatches(account.id, m)) {
      const list = byPerson.get(match.person.id) ?? [];
      list.push({ eventId: m.eventId, match });
      byPerson.set(match.person.id, list);
    }
  }
  const out: AccountMatch[] = [];
  byPerson.forEach((ctx, personId) => {
    const sorted = [...ctx].sort((a, b) => b.match.score - a.match.score || a.eventId.localeCompare(b.eventId));
    out.push({ key: personId, personId, best: sorted[0], contexts: sorted });
  });
  return out.sort((a, b) => b.best.match.score - a.best.match.score || a.personId.localeCompare(b.personId));
}

/** Accepts `personId` or the legacy `lm-<accountId>-<personId>` match id. */
export function personFromRouteId(accountId: string, id: string): string {
  const legacy = `lm-${accountId}-`;
  return id.startsWith(legacy) ? id.slice(legacy.length) : id;
}

/** Thread for this person under any membership: one conversation per person, never duplicated. */
export function threadFor(account: Pick<LocalAccount, 'memberships'>, personId: string): string | undefined {
  for (const m of account.memberships) if (m.accepted[personId]) return m.accepted[personId];
  return undefined;
}

/** A conversation belongs to its saved match context, never the currently edited profile. */
export function introductionForThread(account: LocalAccount, threadId: string, person: Person, eventId?: string): string {
  const membership = account.memberships.find((m) => m.eventId === eventId && m.accepted[person.id] === threadId)
    ?? account.memberships.find((m) => m.accepted[person.id] === threadId);
  const first = person.name.split(' ')[0];
  if (!membership) return `Hi ${first}. We were introduced through a shared community. I'd love to learn more about what you're working on.`;
  const match = computeMatches(account.id, membership).find((m) => m.person.id === person.id);
  if (match?.direction === 'help-other') {
    return `Hi ${first}. We were matched around your goal: "${match.theirs}". One thing I can offer is: "${match.mine}". Would a short conversation be useful?`;
  }
  const dream = match?.mine ?? membership.profile.dreams.find((d) => d.text.trim())?.text;
  return dream
    ? `Hi ${first}. I'm working toward this goal: "${dream}". Your experience caught my attention. Would you be open to a short conversation?`
    : `Hi ${first}. We were introduced through a shared community. Would you be open to a short conversation?`;
}

export function outcomesOf(m: Membership): Outcome[] {
  return m.outcomes ?? [];
}

export function hasOutcome(m: Membership, kind: OutcomeKind, personId: string, dreamText: string): boolean {
  return outcomesOf(m).some((o) => o.kind === kind && o.personId === personId && norm(o.dreamText) === norm(dreamText));
}

export function toggleOutcome(m: Membership, o: Omit<Outcome, 'at'>, at = new Date().toISOString()): Membership {
  const has = hasOutcome(m, o.kind, o.personId, o.dreamText);
  const list = outcomesOf(m);
  return {
    ...m,
    outcomes: has
      ? list.filter((x) => !(x.kind === o.kind && x.personId === o.personId && norm(x.dreamText) === norm(o.dreamText)))
      : [...list, { ...o, at }],
  };
}

export interface Progress {
  events: number;
  dreams: number;
  dreamsWithMatches: number;
  dreamsAchieved: number;
  gives: number;
  othersHelped: number;
}

/**
 * dreams: distinct own dream texts across memberships.
 * dreamsWithMatches: distinct own dreams that at least one current suggestion points to someone able to help with.
 * dreamsAchieved: distinct own dreams the attendee marked achieved on an accepted match.
 * othersHelped: distinct (person + their dream) the attendee marked as helped.
 * events: unique joined membership event ids.
 */
export function computeProgress(account: Pick<LocalAccount, 'id' | 'memberships'>, perMembership?: Map<string, LocalMatch[]>): Progress {
  const dreams = new Set<string>();
  const gives = new Set<string>();
  const matched = new Set<string>();
  const achieved = new Set<string>();
  const helped = new Set<string>();
  const events = new Set<string>();
  for (const m of account.memberships) {
    events.add(m.eventId);
    m.profile.dreams.forEach((d) => d.text.trim() && dreams.add(norm(d.text)));
    m.profile.gives.forEach((g) => g.text.trim() && gives.add(norm(g.text)));
    const list = perMembership?.get(m.eventId) ?? computeMatches(account.id, m);
    list.forEach((x) => x.direction === 'help-you' && matched.add(norm(x.mine)));
    outcomesOf(m).forEach((o) => {
      if (o.kind === 'dream-achieved') achieved.add(norm(o.dreamText));
      else helped.add(`${o.personId}::${norm(o.dreamText)}`);
    });
  }
  return { events: events.size, dreams: dreams.size, dreamsWithMatches: [...matched].filter((d) => dreams.has(d)).length, dreamsAchieved: achieved.size, gives: gives.size, othersHelped: helped.size };
}

export const MILESTONES = [1, 3, 5, 10];

/** Next threshold above count, or null once the last is reached. */
export function nextMilestone(count: number): number | null {
  return MILESTONES.find((t) => t > count) ?? null;
}
