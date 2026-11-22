import type { EventKind } from '../../data/types';
import type { CoachAnswers, DraftGive } from './types';

export const residentOptions = {
  situation: [
    { id: 'new-city', label: 'New to the city' },
    { id: 'find-my-people', label: 'Looking for my people' },
  ],
  hardest: [
    { id: 'outside-work', label: 'Meeting people outside work' },
    { id: 'shared-interests', label: 'Finding people who share my interests' },
    { id: 'know-city', label: 'Getting to know the city' },
  ],
  progress: [
    { id: 'real-friends', label: 'A few real friends here' },
    { id: 'regular-activity', label: 'A regular activity with people I like' },
    { id: 'like-a-local', label: 'Knowing the city like a local' },
  ],
  people: [
    { id: 'hobby-neighbors', label: 'People who share a hobby' },
    { id: 'local-guide', label: 'Someone who knows the city well' },
    { id: 'active-neighbors', label: 'Neighbors who like doing things together' },
  ],
};

export const residentsFirst = (kind: EventKind) => kind === 'Residents community' || kind === 'Alumni community';

const dreams: Record<string, string[]> = {
  'new-city': ['Find someone to explore a new neighborhood with each weekend', 'Ask a neighbor to show me their favorite walking route'],
  'find-my-people': ['Meet two housemates for coffee this month', 'Find someone to go to a weeknight film with'],
  'outside-work': ['Join a weekly board game or film night in the house', 'Meet two neighbors for a weekend coffee outside work'],
  'shared-interests': ['Find two people to run with on weekday mornings', 'Find a housemate to swap recipes with once a month'],
  'know-city': ["Get a local's short list of good cheap dinners near me", 'Explore a new part of town with a neighbor who knows the transit routes'],
  'real-friends': ['Find two neighbors to share a Sunday dinner with twice a month', 'Meet a housemate who wants to take a weekly evening walk'],
  'regular-activity': ['Join a weekly board game or film night in the house', 'Find two people to run with on weekday mornings'],
  'like-a-local': ['Find someone to explore a new neighborhood with each weekend', "Get a local's short list of good cheap dinners near me"],
  'hobby-neighbors': ['Meet a beginner-friendly climbing partner for two sessions this month', 'Find a neighbor to trade book recommendations with over coffee'],
  'local-guide': ['Ask a longtime neighbor for three affordable places to eat near home', 'Meet a local who can show me a weekend market and how to get there'],
  'active-neighbors': ['Meet two housemates who want to start a monthly potluck', 'Find a neighbor who wants to check out a different park each Saturday'],
};

export function residentDreams(answers: CoachAnswers, variant: number) {
  const chosen = [...answers.progress, ...answers.hardest, ...answers.people, ...answers.situation]
    .filter(id => id in dreams);
  if (!chosen.length) return null;
  const p = variant % 2;
  const pool = [...chosen.map(id => dreams[id][p]), ...chosen.map(id => dreams[id][1 - p]),
    'Invite a neighbor to try a new weekend activity with me this month'];
  const mainGoal: Record<string, string> = {
    'real-friends': 'Make a few real friends here in the next 3 months',
    'regular-activity': 'Find a regular activity with people I like in the next 3 months',
    'like-a-local': 'Get to know the city like a local in the next 3 months',
  };
  return { pool, goal: mainGoal[answers.progress[0]] ?? 'Build a routine and meet people in my community over the next 3 months' };
}

const everyday = [
  'Show a newcomer around my neighborhood.',
  'Cook dinner for a few housemates once a month.',
  'Teach a beginner to climb, cook, or play guitar.',
  'Share my list of favorite local spots.',
];
export const isEverydayGive = (id: string) => id.startsWith('everyday-give-');
export function withEverydayGives(items: DraftGive[], kind: EventKind): DraftGive[] {
  const base = items.filter(item => !isEverydayGive(item.id));
  const options = everyday.map((text, index): DraftGive => {
    const id = `everyday-give-${index}`;
    return items.find(item => item.id === id) ?? { id, text, selected: false, evidence: '', source: 'ai_draft' };
  });
  return residentsFirst(kind) ? [...options, ...base] : [...base, ...options];
}
