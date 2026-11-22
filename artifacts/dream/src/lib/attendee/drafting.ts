// Deterministic preview drafting. No model, no network: rules over the person's own words.
import type { CoachAnswers, DraftDream, Topic } from './types';
import type { EventKind } from '../../data/types';
import { residentDreams, residentOptions, residentsFirst } from './resident-coaching';
import { clip, lowerFirst, sentence, topicOf, topicsOf, uid, upperFirst } from './text';

export interface Option { id: string; label: string }

export const COACH_STEPS: { key: keyof Omit<CoachAnswers, 'other'>; title: string; max: number; options: Option[] }[] = [
  {
    key: 'situation', title: 'Which of these sounds most like you right now?', max: 1,
    options: [
      { id: 'new', label: 'Starting something new' }, { id: 'grow', label: 'Growing something I already run' },
      { id: 'role', label: 'Finding my next role' }, { id: 'switch', label: 'Switching careers' },
      { id: 'learn', label: 'Learning a new skill' }, { id: 'network', label: 'Building my network' },
      { id: 'raise', label: 'Raising money' }, { id: 'other', label: 'Something else' },
    ],
  },
  {
    key: 'hardest', title: "What's the hardest part at the moment?", max: 2,
    options: [
      { id: 'customers', label: 'Finding customers' }, { id: 'people', label: 'Finding the right people' },
      { id: 'next', label: 'Knowing what to do next' }, { id: 'confidence', label: 'Confidence' },
      { id: 'time', label: 'Time' }, { id: 'money', label: 'Money' },
      { id: 'skills', label: "Skills I don't have yet" }, { id: 'decision', label: 'Getting in front of decision makers' },
    ],
  },
  {
    key: 'progress', title: 'In 3 months, what would feel like real progress?', max: 1,
    options: [
      { id: 'customer', label: 'My first paying customer' }, { id: 'job', label: 'A job offer or interview' },
      { id: 'mentor', label: 'A mentor I talk to regularly' }, { id: 'cofounder', label: 'A cofounder or collaborator' },
      { id: 'funding', label: 'Funding conversations' }, { id: 'version', label: 'A finished first version of something' },
      { id: 'clarity', label: 'Clarity on my direction' },
    ],
  },
  {
    key: 'people', title: 'Who would be most useful to meet?', max: 2,
    options: [
      { id: 'done', label: 'Someone who has done this before' }, { id: 'customers', label: 'Potential customers' },
      { id: 'investors', label: 'Investors' }, { id: 'hiring', label: 'Hiring managers' },
      { id: 'technical', label: 'Technical people' }, { id: 'creative', label: 'Creative people' },
      { id: 'operators', label: 'Operators' }, { id: 'peers', label: 'Peers at my stage' },
    ],
  },
];

export function labelFor(key: keyof Omit<CoachAnswers, 'other'>, id: string): string {
  return [...(COACH_STEPS.find((s) => s.key === key)?.options ?? []), ...residentOptions[key]].find((o) => o.id === id)?.label ?? id;
}

export function coachOptions(index: number, kind: EventKind): Option[] {
  const step = COACH_STEPS[index];
  return residentsFirst(kind) ? [...residentOptions[step.key], ...step.options] : [...step.options, ...residentOptions[step.key]];
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mk = (text: string): DraftDream => ({ id: uid('d'), text: sentence(text), category: topicOf(text), source: 'ai_draft', selected: false });

function dedupe(list: string[]): string[] {
  const seen = new Set<string>();
  return list.filter((t) => {
    const k = t.toLowerCase().replace(/[^a-z]/g, '');
    if (!t.trim() || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/* ---------------- Mode A ---------------- */

export interface DreamQuestion { dream: number; q: string }

/** One or two targeted questions for a single dream, based only on what that dream already says. */
export function followupsForDream(text: string): string[] {
  const t = text.trim();
  const low = ` ${t.toLowerCase()} `;
  const q: string[] = [];
  const hasWho = topicsOf(low).some((x) => ['customers', 'hiring', 'partnerships', 'funding', 'press'].includes(x)) || /\b(for|with|at|from)\s+(a|an|the|my)?\s*[a-z]{3,}/.test(low);
  const hasTime = /\d|month|week|year|deadline|summer|fall|autumn|spring|winter|by (the )?end|this season/.test(low);
  const hasStage = /\b(already|currently|started|launched|running|idea|been|since|now have|i have)\b/.test(low);
  if (!hasWho) q.push('Who would you most need to reach for this one, for example a type of customer, mentor, employer, or collaborator?');
  if (!hasTime) q.push('Is there a date or moment that makes this one matter now?');
  if (!hasStage && t.length < 120) q.push('Where are you today with this one: just an idea, early steps, or already underway?');
  if (!q.length) q.push('What would a good first conversation about this one help you decide or do?');
  return q.slice(0, 2);
}

export function typedFollowups(typed: [string, string, string]): DreamQuestion[] {
  return typed.flatMap((t, i) => followupsForDream(t).map((q) => ({ dream: i, q })));
}

export async function previewFollowups(typed: [string, string, string]): Promise<DreamQuestion[]> {
  await wait(650);
  return typedFollowups(typed);
}

/** Normalized form used to catch exact duplicate dreams. */
export function dreamKey(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Each output dream refines exactly one input dream, using only that dream's follow-up answers. */
export function typedSynthesis(typed: [string, string, string], followups: { q: string; a: string; dream: number }[]): { northStar: string; dreams: DraftDream[] } {
  const dreams = typed.map((raw, i) => {
    const answers = followups.filter((f) => f.dream === i && f.a.trim()).map((f) => sentence(upperFirst(f.a.trim())));
    const base = sentence(upperFirst(raw.trim()));
    return { ...mk([base, ...answers].join(' ')), dreamIndex: i };
  });
  return { northStar: sentence(clip(typed[0], 18)), dreams };
}

export async function previewTypedSynthesis(typed: [string, string, string], followups: { q: string; a: string; dream: number }[]): Promise<{ northStar: string; dreams: DraftDream[] }> {
  await wait(1100);
  return typedSynthesis(typed, followups);
}

/* ---------------- Mode B ---------------- */

const SITUATION: Record<string, string> = {
  new: 'get something new off the ground', grow: 'grow what you already run', role: 'land your next role', switch: 'make your career switch real',
  learn: 'build a new skill you can use', network: 'build a network that actually helps', raise: 'raise money for what you are building',
};
const PROGRESS: Record<string, [string, string]> = {
  customer: ['land your first paying customer', 'Close my first paying customer'],
  job: ['get a real interview or offer', 'Get two interviews for the kind of role I want'],
  mentor: ['have a mentor you talk to regularly', 'Find a mentor who will meet with me once a month'],
  cofounder: ['find a cofounder or collaborator', 'Meet two potential cofounders or collaborators'],
  funding: ['be in real funding conversations', 'Start three real conversations with investors'],
  version: ['finish a first version you can show people', 'Finish a first version and show it to five people'],
  clarity: ['get clear on your direction', 'Decide on one direction after talking with people who chose before'],
};
const HARDEST: Record<string, [string, string]> = {
  customers: ['Get introduced to two people who could become customers', 'Learn where my first customers actually spend time'],
  people: ['Ask a community organizer for two introductions to people who have done what I want to do', 'Meet a peer who has reached a similar goal and ask what they did first'],
  next: ['Map my next three steps with someone who has done this', 'Get a blunt read on my plan from someone a few steps ahead'],
  confidence: ['Pitch my idea to a friendly expert and get honest feedback', 'Practice my ask with someone who hears pitches all the time'],
  time: ['Learn how a busy operator protects time for the work that matters', 'Find a collaborator who can take on part of the work'],
  money: ['Find one source of funding or revenue to cover the next 3 months', 'Talk with someone who has bootstrapped through the same stage'],
  skills: ['Find someone who will teach me the skill I am missing', 'Get hands-on help from someone who does this daily'],
  decision: ['Get a warm intro to one decision maker in my target market', 'Learn how to get a meeting with buyers who usually say no'],
};
const PEOPLE: Record<string, [string, string]> = {
  done: ['Spend an hour with someone who has already done this', 'Meet two people who were exactly here a year ago'],
  customers: ['Talk with three potential customers about what they need', 'Run my offer past two people who might buy it'],
  investors: ['Get warm intros to two investors who back this stage', 'Have an investor pressure-test my plan'],
  hiring: ['Meet a hiring manager in the field I want to join', 'Get my resume reviewed by someone who hires for this role'],
  technical: ['Find a technical person to review what I am building', 'Meet an engineer who might build with me'],
  creative: ['Meet a designer or creative who can sharpen how I present this', 'Find a creative collaborator for the next project'],
  operators: ['Learn from an operator who has run this at scale', 'Get an operator to review how I run things today'],
  peers: ['Meet two peers at my stage to trade notes regularly', 'Start a small peer group with people working on similar things'],
};

export async function previewCoachingSynthesis(c: CoachAnswers, variant: number): Promise<{ northStar: string; dreams: DraftDream[] }> {
  await wait(1400 + variant * 200);
  return coachingSynthesis(c, variant);
}

export function coachingSynthesis(c: CoachAnswers, variant: number): { northStar: string; dreams: DraftDream[] } {
  const resident = residentDreams(c, variant);
  if (resident) {
    const p = variant % 2;
    const existing = [
      PROGRESS[c.progress[0]]?.[1],
      ...c.hardest.map(id => HARDEST[id]?.[p]),
      ...c.people.map(id => PEOPLE[id]?.[p]),
    ].filter((text): text is string => !!text);
    return { northStar: sentence(resident.goal),
      dreams: dedupe([resident.pool[0], ...existing, ...resident.pool.slice(1)]).slice(0, [4, 5, 3][variant % 3]).map(mk) };
  }
  const sitId = c.situation[0] ?? 'new';
  const sit = sitId === 'other' && c.other.trim() ? lowerFirst(clip(c.other, 10)) : SITUATION[sitId] ?? SITUATION.new;
  const prog = PROGRESS[c.progress[0] ?? 'clarity'] ?? PROGRESS.clarity;
  const ns = [
    `${upperFirst(sit)} and ${prog[0]} in the next 3 months`,
    `In the next 3 months, ${prog[0]} so you can ${sit}`,
    `The one thing that matters now: ${prog[0]}, because that is what lets you ${sit}`,
  ][variant % 3];
  const p = variant % 2;
  const pool: string[] = [prog[p]];
  c.hardest.forEach((h) => HARDEST[h] && pool.push(HARDEST[h][p]));
  c.people.forEach((h) => PEOPLE[h] && pool.push(PEOPLE[h][p]));
  c.hardest.forEach((h) => HARDEST[h] && pool.push(HARDEST[h][1 - p]));
  c.people.forEach((h) => PEOPLE[h] && pool.push(PEOPLE[h][1 - p]));
  pool.push(prog[1 - p]);
  const rotated = variant === 0 ? pool : [pool[0], ...pool.slice(1 + variant), ...pool.slice(1, 1 + variant)];
  const count = [4, 5, 3][variant % 3];
  return { northStar: sentence(ns), dreams: dedupe(rotated).slice(0, Math.max(3, count)).map(mk) };
}

export function blankDreams(): DraftDream[] {
  return [0, 1, 2].map(() => ({ id: uid('d'), text: '', category: 'general' as Topic, source: 'user_added', selected: false }));
}
