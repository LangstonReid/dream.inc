import { people } from '@/data/people';
import { getEvents, getMatches, getThreads } from './selectors';
import { topicOf } from './attendee/text';
import type { Topic } from './attendee/types';
import type { StoreState } from './store';
import type { DreamEvent } from '@/data/types';
import { colivingDemo } from './runtime-mode';
import { colivingMetrics } from './coliving-metrics';

export type AnalyticsRange = 'night' | 'month' | 'all';
export type DreamStatus = 'open' | 'in_progress' | 'done' | 'not_relevant';
export interface DreamCheckin { status: DreamStatus; at: string; promptedAt: string; source: 'self_report' }
export interface AnalyticsPreferences {
  actions: Record<string, string>;
  stories: Record<string, { text: string; approved: boolean }>;
  shares: Record<string, { token: string; enabled: boolean; snapshot: CommunityMetrics; brand?: { primary: string; accent: string } }>;
}
export const emptyAnalytics = (): AnalyticsPreferences => ({ actions: {}, stories: {}, shares: {} });
export const DAY = 86400000;
export const TOPIC_LABELS: Record<Topic, string> = {
  customers: 'Customers and sales', funding: 'Funding and investors', hiring: 'Hiring and cofounders',
  career: 'Career moves', mentorship: 'Mentorship and direction', press: 'Press and storytelling',
  partnerships: 'Partnerships', product: 'Building a product', skills: 'Learning and expertise',
  network: 'Introductions and networks', retail: 'Retail opportunities', distribution: 'Reaching more people',
  manufacturing: 'Making physical products', community: 'Community building', pricing: 'Pricing and finances',
  'real-estate': 'Space and property', general: 'Other goals and offers',
};
export interface AnalyticsText { id: string; personId: string; name: string; text: string; category: Topic; status: DreamStatus; eventId: string }
export interface AnalyticsPerson { id: string; name: string; joinedAt: string; shared: boolean; eventId: string }
export interface Theme { label: string; count: number; examples: AnalyticsText[] }
export interface AttentionItem { id: string; personId: string; name: string; eventId: string; eventName: string; reason: string; action: 'Find a match' | 'Send reminder' | 'Nudge both' | 'Send a nudge'; text: string; since?: string }
export interface CommunityMetrics {
  scope: string; title: string; range: AnalyticsRange; rangeLabel: string; eventCount: number;
  start: string; end: string; anchor: string; dateEstimated: boolean;
  joined: number; shared: number; matched: number; accepted: number; talking: number; gotHelp: number;
  matchesMade: number; acceptedMatches: number;
  summary: string; funnelTakeaway: string; supplyTakeaway: string; themeTakeaway: string; activityTakeaway: string;
  stages: { key: string; label: string; count: number; people: AnalyticsPerson[] }[];
  dreamStatus: { label: string; count: number }[];
  categories: { key: string; label: string; wanted: number; offered: number; gap: number }[];
  dreams: AnalyticsText[]; gives: AnalyticsText[];
  dreamThemes: Theme[]; giveThemes: Theme[];
  activity: { at: string; label: string; people: number; matches: number; accepted: number; messages: number }[];
  attention: AttentionItem[];
  connectors: { id: string; name: string; count: number; becameGiver: boolean; eventName: string }[];
  stories: { id: string; text: string; approved: boolean }[];
}
export function shortName(name: string) {
  const words = name.trim().split(/\s+/);
  return words.length > 1 ? `${words[0]} ${words.at(-1)?.[0]}.` : words[0];
}
/** Seed events lack a machine-readable event date. Never silently substitute creation time. */
export function eventAnchor(event: DreamEvent) {
  if (event.startsAt && Number.isFinite(Date.parse(event.startsAt))) return { time: Date.parse(event.startsAt), estimated: false };
  const year = new Date(event.createdAt).getFullYear();
  const match = event.dateLabel.match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})/);
  if (match) return { time: Date.parse(`${match[1]} ${match[2]}, ${year} 00:00:00`), estimated: false };
  return { time: Date.parse(event.createdAt), estimated: true };
}
export function defaultRange(event: DreamEvent): AnalyticsRange {
  return Date.now() - eventAnchor(event).time > 30 * DAY ? 'all' : 'month';
}
const THEME_RULES: [RegExp, string][] = [
  [/first.*(customer|client)|paying|paid pilot|design partner/i, 'Finding the first paying customers'],
  [/co.?founder|collaborator/i, 'Finding the right person to build with'],
  [/rais|invest|fund|seed|capital|angel/i, 'Getting access to funding and investors'],
  [/career|role|job|interview|switch|leav.*start|move into|moving into/i, 'Taking the next step at work'],
  [/hir|recruit|apprentice|team/i, 'Building and supporting a stronger team'],
  [/lease|space|property|location|landlord|housing/i, 'Finding space for the next chapter'],
  [/intro|network|connect|know.*who/i, 'Meeting people who can open doors'],
  [/design|product|engineer|app|build|code|technical/i, 'Building and improving a useful product'],
  [/market|sales|sell|audience|distribut|customer|client/i, 'Reaching more of the right people'],
  [/mentor|advice|decid|coach|plan|direction/i, 'Learning from someone who has done it'],
];
const FALLBACK_THEMES: Record<Topic, string> = {
  customers: 'Finding and keeping the right customers', funding: 'Finding funding for the next stage',
  hiring: 'Finding the right people to work with', career: 'Taking the next step at work',
  mentorship: 'Getting practical advice from experienced people', press: 'Getting a story to the right audience',
  partnerships: 'Building partnerships that move work forward', product: 'Making a useful product work better',
  skills: 'Sharing practical skills and hands-on expertise', network: 'Meeting people who can open doors',
  retail: 'Getting products into the right stores', distribution: 'Reaching more of the right people',
  manufacturing: 'Finding partners to make physical products', community: 'Building a stronger local community together',
  pricing: 'Making the numbers work for a business', 'real-estate': 'Finding space for the next chapter',
  general: 'Finding practical support for the next step',
};
function analyticsTopic(text: string): Topic {
  const category = topicOf(text);
  if (category !== 'general') return category;
  if (/\b(ops|operations|design|marketing|finance|accountant|legal|data|research|lawyer)\b/i.test(text)) return 'skills';
  if (/\b(invest|angel|pre-seed|fundrais)/i.test(text)) return 'funding';
  if (/\b(office|desk|warehouse|venue|kitchen|lease)/i.test(text)) return 'real-estate';
  if (/\b(career|move into|switch|job)/i.test(text)) return 'career';
  if (/\b(negotiat|term sheet|priced|budget)/i.test(text)) return 'pricing';
  return category;
}
function themes(items: AnalyticsText[]): Theme[] {
  const grouped = new Map<string, AnalyticsText[]>();
  for (const item of items) {
    const label = THEME_RULES.find(([rule]) => rule.test(item.text))?.[1] ?? FALLBACK_THEMES[item.category];
    grouped.set(label, [...(grouped.get(label) ?? []), item]);
  }
  return [...grouped].map(([label, examples]) => ({ label, examples, count: examples.length })).sort((a, b) => b.count - a.count);
}
export function computeCommunityMetrics(state: StoreState, eventId?: string, range: AnalyticsRange = 'all', now = Date.now()): CommunityMetrics {
  if(colivingDemo)return colivingMetrics(state,eventId,range,now);
  const events = getEvents(state).filter((event) => !eventId || event.id === eventId);
  const ids = new Set(events.map((event) => event.id));
  const anchor = events.length ? Math.min(...events.map((event) => eventAnchor(event).time)) : now;
  const start = !eventId || range === 'all' ? -Infinity : anchor;
  const end = Math.min(now + 1, !eventId || range === 'all' ? Infinity : anchor + (range === 'night' ? 1 : 30) * DAY);
  const inside = (date: string) => { const at = Date.parse(date); return Number.isFinite(at) && at >= start && at < end; };
  const members: AnalyticsPerson[] = [];
  const dreams: AnalyticsText[] = [];
  const gives: AnalyticsText[] = [];
  const checkins = state.dreamCheckins ?? {};
  for (const event of events) {
    for (const person of people.filter((p) => p.eventIds.includes(event.id) && p.status !== 'invited' && inside(p.joinedAt))) {
      members.push({ id: person.id, name: shortName(person.name), joinedAt: person.joinedAt, shared: person.status === 'network', eventId: event.id });
      if (person.status !== 'network') continue;
      dreams.push({ id: `${event.id}:${person.id}:dream`, personId: person.id, name: shortName(person.name), text: person.dream, category: analyticsTopic(person.dream), status: 'open', eventId: event.id });
      gives.push({ id: `${event.id}:${person.id}:give`, personId: person.id, name: shortName(person.name), text: person.give, category: analyticsTopic(person.give), status: 'open', eventId: event.id });
    }
    for (const account of Object.values(state.attendee.accounts)) {
      const membership = account.memberships.find((m) => m.eventId === event.id);
      if (!membership || !inside(membership.completedAt)) continue;
      const personId = `acct:${account.id}`;
      const name = shortName(`${account.firstName} ${account.lastName}`);
      members.push({ id: personId, name, joinedAt: membership.completedAt, shared: true, eventId: event.id });
      for (const item of membership.profile.dreams) {
        const checkin = checkins[`${account.id}:${event.id}:${item.id}`];
        const achieved = membership.outcomes?.some((outcome) => outcome.kind === 'dream-achieved' && outcome.dreamText === item.text && inside(outcome.at));
        const status = checkin && inside(checkin.at) ? checkin.status : achieved ? 'done' : 'open';
        dreams.push({ id: item.id, personId, name, text: item.text, category: item.category, status, eventId: event.id });
      }
      gives.push(...membership.profile.gives.map((item) => ({ id: item.id, personId, name, text: item.text, category: item.category, status: 'open' as const, eventId: event.id })));
    }
  }
  if (!eventId) {
    // An unchanged dream or offer shared at several events is still one community need.
    for (const list of [dreams, gives]) {
      const seen = new Set<string>();
      for (let i = list.length - 1; i >= 0; i--) {
        const key = `${list[i].personId}:${list[i].text.trim().toLowerCase()}`;
        if (seen.has(key)) list.splice(i, 1);
        else seen.add(key);
      }
    }
  }
  // A person counts once at organization level, even if they joined more than one event.
  const unique = (list: AnalyticsPerson[]) => [...new Map(list.map((person) => [person.id, person])).values()];
  const joinedPeople = unique(members);
  const sharedPeople = unique(members.filter((person) => person.shared));
  const known = new Set(members.map((person) => person.id));
  const matches = getMatches(state).filter((match) => ids.has(match.eventId) && inside(match.createdAt));
  const acceptedMatches = matches.filter((match) => match.status === 'accepted');
  const participants = (list: typeof matches) => new Set(list.flatMap((match) => [match.aId, match.bId]).filter((id) => known.has(id)));
  const matchedIds = participants(matches);
  const acceptedIds = participants(acceptedMatches);
  const threads = getThreads(state).filter((thread) => matches.some((match) => match.id === thread.matchId));
  const talkingIds = participants(matches.filter((match) => threads.some((thread) => {
    if (thread.matchId !== match.id) return false;
    const messages = thread.messages.filter((message) => inside(message.at));
    return messages.length >= 3 && new Set(messages.map((message) => message.from)).size === 2;
  })));
  const helpedIds = new Set(dreams.filter((dream) => dream.status === 'done' || dream.status === 'in_progress').map((dream) => dream.personId));
  const stages = [
    { key: 'joined', label: 'Joined', count: joinedPeople.length, people: joinedPeople },
    { key: 'shared', label: 'Shared dreams and gives', count: sharedPeople.length, people: sharedPeople },
    { key: 'matched', label: 'Got a match', count: matchedIds.size, people: joinedPeople.filter((person) => matchedIds.has(person.id)) },
    { key: 'accepted', label: 'Accepted a match', count: acceptedIds.size, people: joinedPeople.filter((person) => acceptedIds.has(person.id)) },
    { key: 'talking', label: 'Had a real conversation', count: talkingIds.size, people: joinedPeople.filter((person) => talkingIds.has(person.id)) },
    { key: 'helped', label: 'Dream moved forward', count: helpedIds.size, people: joinedPeople.filter((person) => helpedIds.has(person.id)) },
  ];
  const categoryRows = (Object.keys(TOPIC_LABELS) as Topic[]).map((key) => {
    const wanted = dreams.filter((dream) => dream.category === key && dream.status !== 'not_relevant').length;
    const offered = gives.filter((give) => give.category === key).length;
    return { key, label: TOPIC_LABELS[key], wanted, offered, gap: wanted - offered };
  }).filter((category) => category.wanted + category.offered > 0);
  const visible = [...categoryRows].sort((a, b) => b.wanted + b.offered - a.wanted - a.offered).slice(0, 8).sort((a, b) => b.gap - a.gap);
  const rest = categoryRows.filter((category) => !visible.includes(category));
  const categories = [...visible, ...(rest.length ? [{ key: 'other', label: 'Other', wanted: rest.reduce((n, row) => n + row.wanted, 0), offered: rest.reduce((n, row) => n + row.offered, 0), gap: rest.reduce((n, row) => n + row.gap, 0) }] : [])];
  const gap = [...categoryRows].sort((a, b) => b.gap - a.gap)[0];
  const surplus = [...categoryRows].sort((a, b) => a.gap - b.gap)[0];
  const topWanted = [...categoryRows].sort((a, b) => b.wanted - a.wanted)[0];
  const topOffered = [...categoryRows].sort((a, b) => b.offered - a.offered)[0];
  const dreamThemes = themes(dreams.filter((dream) => dream.status !== 'not_relevant'));
  const giveThemes = themes(gives);
  const earliest = Math.min(anchor - 7 * DAY, ...members.map((person) => Date.parse(person.joinedAt)));
  const bucketCount = !eventId ? 12 : range === 'night' ? 24 : range === 'month' ? 6 : Math.min(54, Math.max(2, Math.ceil((now - earliest) / (7 * DAY)) + 1));
  const step = !eventId ? 365 * DAY / 12 : range === 'night' ? DAY / 24 : 7 * DAY;
  const currentWeekStart = anchor + Math.floor((now - anchor) / step) * step;
  const bucketStart = !eventId ? now - 365 * DAY : range === 'all' ? currentWeekStart - (bucketCount - 1) * step : range === 'night' ? anchor : anchor - 7 * DAY;
  const activity = Array.from({ length: bucketCount }, (_, index) => {
    const at = bucketStart + index * step;
    const during = (date: string) => { const t = Date.parse(date); return t >= at && t < at + step && inside(date); };
    return {
      at: new Date(at).toISOString(),
      label: new Date(at).toLocaleDateString('en-US', range === 'night' ? { hour: 'numeric' } : !eventId ? { month: 'short' } : { month: 'short', day: 'numeric' }),
      people: members.filter((person) => during(person.joinedAt)).length,
      matches: matches.filter((match) => during(match.createdAt)).length,
      // Existing records do not have acceptance timestamps; do not invent a weekly count.
      accepted: 0,
      messages: threads.reduce((n, thread) => n + thread.messages.filter((message) => during(message.at)).length, 0),
    };
  });
  const prefs = state.analytics ?? emptyAnalytics();
  const attention: AttentionItem[] = [];
  const eventName = (id: string) => events.find((event) => event.id === id)?.name ?? 'Event';
  for (const person of members) {
    const age = now - Date.parse(person.joinedAt);
    const none = !matches.some((match) => match.eventId === person.eventId && [match.aId, match.bId].includes(person.id));
    if (person.shared && none && age > 3 * DAY) attention.push({ id: `unmatched:${person.eventId}:${person.id}`, personId: person.id, name: person.name, eventId: person.eventId, eventName: eventName(person.eventId), reason: 'Shared their dreams more than 3 days ago, with no match yet.', action: 'Find a match', text: '', since: person.joinedAt });
    if (!person.shared && age > 2 * DAY) attention.push({ id: `unfinished:${person.eventId}:${person.id}`, personId: person.id, name: person.name, eventId: person.eventId, eventName: eventName(person.eventId), reason: 'Started joining more than 2 days ago and has not finished.', action: 'Send a nudge', text: `You started sharing your dreams at ${eventName(person.eventId)}. Finish in 2 minutes to meet people who could help.`, since: person.joinedAt });
  }
  for (const match of matches) {
    const person = members.find((p) => p.id === match.bId && p.eventId === match.eventId);
    if (!person) continue;
    if (match.status === 'pending' && now - Date.parse(match.createdAt) > 5 * DAY) attention.push({ id: `pending:${match.eventId}:${person.id}`, personId: person.id, name: person.name, eventId: match.eventId, eventName: eventName(match.eventId), reason: 'A suggested introduction has been waiting for 5 days.', action: 'Send reminder', text: `Someone at ${eventName(match.eventId)} may be able to help with your dream. Take a moment to review your introduction.`, since: match.createdAt });
    const thread = threads.find((t) => t.matchId === match.id);
    if (thread && thread.messages.length > 0 && thread.messages.length <= 2 && now - Date.parse(thread.messages.at(-1)!.at) > 7 * DAY) attention.push({ id: `quiet:${match.eventId}:${person.id}`, personId: person.id, name: person.name, eventId: match.eventId, eventName: eventName(match.eventId), reason: 'The conversation has been quiet for more than a week.', action: 'Nudge both', text: `A small follow-up could turn your introduction at ${eventName(match.eventId)} into something useful. Would you like to pick up the conversation?`, since: thread.messages.at(-1)!.at });
  }
  // The seed model stores a receiver (a) and giver (b), not an AI-inferred direction.
  const connectorCounts = new Map<string, number>();
  for (const match of acceptedMatches) connectorCounts.set(match.bId, (connectorCounts.get(match.bId) ?? 0) + 1);
  const connectors = [...connectorCounts].map(([id, count]) => ({
    id, name: members.find((p) => p.id === id)?.name ?? '', count,
    // Creation order is all the demo can establish; never imply a verified help outcome.
    becameGiver: acceptedMatches.some((received) => received.aId === id && acceptedMatches.some((given) => given.bId === id && Date.parse(given.createdAt) > Date.parse(received.createdAt))),
    eventName: eventName(acceptedMatches.find((m) => m.bId === id)!.eventId),
  })).filter((person) => person.name).sort((a, b) => b.count - a.count);
  const stories = acceptedMatches.filter((match) => threads.some((t) => t.matchId === match.id && t.messages.filter((m) => inside(m.at)).length >= 5) || dreams.some((dream) => dream.personId === match.aId && ['in_progress', 'done'].includes(dream.status))).slice(0, 5).map((match) => {
    const progress = dreams.some((dream) => dream.personId === match.aId && ['in_progress', 'done'].includes(dream.status));
    const fallback = progress ? 'A community member accepted an introduction and later reported progress on a dream. This is a self-reported outcome, not independent confirmation that the match caused it.' : 'Two community members accepted an introduction and exchanged at least five messages. They have continued the conversation; an outcome has not yet been reported.';
    const saved = prefs.stories[match.id];
    return { id: match.id, text: saved?.text ?? fallback, approved: saved?.approved ?? false };
  });
  const biggestDrop = stages.slice(0, 4).map((stage, index) => ({ from: stage.label.toLowerCase(), to: stages[index + 1].label.toLowerCase(), count: Math.max(0, stage.count - stages[index + 1].count) })).sort((a, b) => b.count - a.count)[0];
  const recentMessages = activity.at(-1)?.messages ?? 0;
  const scope = eventId ?? 'organization';
  const rangeLabel = !eventId ? 'All time' : range === 'night' ? 'Event night' : range === 'month' ? 'First 30 days' : 'All time';
  const actionsById = new Map<string, AttentionItem>();
  for (const item of attention) {
    const existing = actionsById.get(item.id);
    if (!existing || Date.parse(item.since ?? '') < Date.parse(existing.since ?? '')) actionsById.set(item.id, item);
  }
  return {
    scope, title: eventId ? events[0]?.name ?? 'Event' : 'Your whole community', range, rangeLabel, eventCount: events.length,
    start: Number.isFinite(start) ? new Date(start).toISOString() : '', end: new Date(end).toISOString(), anchor: new Date(anchor).toISOString(), dateEstimated: events.some((event) => eventAnchor(event).estimated),
    joined: joinedPeople.length, shared: sharedPeople.length, matched: matchedIds.size, accepted: acceptedIds.size, talking: talkingIds.size, gotHelp: helpedIds.size, matchesMade: matches.length, acceptedMatches: acceptedMatches.length,
    summary: `${joinedPeople.length} people joined and ${sharedPeople.length} shared their dreams and what they can offer. ${matchedIds.size} have a suggested match, and ${talkingIds.size} have exchanged at least three messages with someone. ${helpedIds.size ? `${helpedIds.size} people have reported that a dream moved forward.` : 'No one has reported progress on a dream yet; a match or conversation alone does not count as getting help.'} ${topWanted && topOffered ? `People most want ${topWanted.label.toLowerCase()} and most offer ${topOffered.label.toLowerCase()}.` : 'As people share more, their needs and offers will become clearer.'}`,
    funnelTakeaway: joinedPeople.length ? biggestDrop?.count ? `The biggest step to help with is from “${biggestDrop.from}” to “${biggestDrop.to}”: ${biggestDrop.count} people have not taken that next step.` : 'Everyone who joined has taken each of these steps so far.' : 'No one has joined in this time period yet.',
    supplyTakeaway: gap ? `${gap.gap > 0 ? `${gap.label} has the largest unmet need: ${gap.wanted} wanted and ${gap.offered} offered.` : 'No category currently has more requests than offers.'} ${surplus && surplus.gap < 0 ? `${surplus.label} has ${Math.abs(surplus.gap)} more offers than requests.` : ''} ${gap.wanted > 0 && gap.offered === 0 ? `Consider inviting 3 to 5 people who can help with ${gap.label.toLowerCase()}.` : ''}` : 'There are no dreams or offers to compare for this period.',
    themeTakeaway: dreamThemes.length ? `The most common direction is “${dreamThemes[0].label.toLowerCase()},” with ${dreamThemes[0].count} dreams. These groups reflect the words people shared.` : 'Themes will appear when people share their dreams.',
    activityTakeaway: activity.some((row) => row.messages || row.matches) ? `${recentMessages} messages were sent in the latest ${range === 'night' ? 'hour' : !eventId ? 'month' : 'week'} shown. ${recentMessages ? 'People are continuing their conversations.' : 'A thoughtful follow-up may help people reconnect.'}` : 'No new matches or messages were recorded in this period.',
    stages, dreamStatus: [{ label: 'Open', count: dreams.filter((d) => d.status === 'open').length }, { label: 'In progress', count: dreams.filter((d) => d.status === 'in_progress').length }, { label: 'Done', count: dreams.filter((d) => d.status === 'done').length }],
    categories, dreams, gives, dreamThemes, giveThemes, activity,
    attention: [...actionsById.values()].filter((item) => !prefs.actions[item.id] || now - Date.parse(prefs.actions[item.id]) >= 7 * DAY),
    connectors, stories,
  };
}
