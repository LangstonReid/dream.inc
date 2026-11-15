// Deterministic preview drafting. No model, no network: rules over the person's own words.
import type { CoachAnswers, DraftDream, Topic } from './types';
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
  return COACH_STEPS.find((s) => s.key === key)?.options.find((o) => o.id === id)?.label ?? id;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mk = (text: string): DraftDream => ({ id: uid('d'), text: sentence(text), category: topicOf(text), source: 'ai_draft', selected: true });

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

export async function previewFollowups(typed: [string, string, string]): Promise<string[]> {
  await wait(650);
  const [a1, a2, a3] = typed.map((t) => t.trim());
  const all = `${a1} ${a2} ${a3}`.toLowerCase();
  const q: string[] = [];
  if (!a2) q.push('What has gotten in the way so far, or what have you already tried?');
  const hasWho = topicsOf(all).some((t) => ['customers', 'hiring', 'partnerships', 'funding', 'press'].includes(t)) || /\bfor\s+(a|an|the)?\s*[a-z]+/.test(a1.toLowerCase());
  if (!hasWho) q.push('Who exactly would you need to reach, for example a type of customer, investor, or role?');
  if (!/\d|month|week|year|deadline|by (the )?(end|fall|spring|summer|winter)/.test(all)) q.push('Is there a date or deadline that makes this matter now?');
  if (q.length < 3 && a1.length < 70) q.push('Where are you today with this: idea, early, or already running?');
  return q.slice(0, 3);
}

const TOPIC_DREAMS: Record<Topic, [string, string]> = {
  customers: ['Get introduced to two people who could become paying customers', 'Talk with someone who has sold to this exact kind of customer'],
  funding: ['Get warm intros to two investors who write first checks in my space', 'Have my pitch pressure-tested by someone who has raised before'],
  hiring: ['Meet someone who has hired an early team and will review my job post', 'Get introduced to two strong candidates for my first hire'],
  career: ['Get an honest read on my next move from someone who made a similar switch', 'Get introduced to a hiring manager in the field I want to join'],
  mentorship: ['Find a mentor a few steps ahead who will talk with me monthly', 'Spend an hour with someone who has made this same decision'],
  press: ['Meet an editor or reporter who covers my space', 'Get feedback on my pitch from someone who has landed coverage'],
  partnerships: ['Get introduced to a decision maker at one potential partner', 'Learn how a first partnership deal is structured from someone who closed one'],
  product: ['Get blunt feedback on my first version from someone who has shipped one', 'Find a technical collaborator to help build the next version'],
  skills: ['Find someone who will teach me the skill I am missing, hands on', 'Get a code or work review from someone who does this daily'],
  network: ['Meet two people at my stage working on something similar', 'Get introduced to a connector who knows the people I need'],
  retail: ['Talk with a current or former buyer about how retail deals really work', 'Get introduced to one retailer that fits my product'],
  distribution: ['Meet someone who has built a channel that reaches my audience', 'Get introduced to one partner who already reaches my customers'],
  manufacturing: ['Get introduced to a manufacturer who can do a small first run', 'Talk with someone who has taken a physical product to production'],
  community: ['Meet local organizers who already gather the people I want to reach', 'Find a partner who runs a group my work could serve'],
  pricing: ['Have my pricing reviewed by someone who has priced a similar product', 'Talk with someone who raised prices without losing customers'],
  'real-estate': ['Talk with someone who has negotiated a lease like mine', 'Get introduced to a broker or landlord in my area'],
  general: ['Get honest feedback on my plan from someone a few steps ahead', 'Meet one person who has already done what I am attempting'],
};

export async function previewTypedSynthesis(typed: [string, string, string], followups: { q: string; a: string }[]): Promise<{ northStar: string; dreams: DraftDream[] }> {
  await wait(1100);
  const [a1, a2, a3] = typed.map((t) => t.trim());
  const answers = followups.map((f) => f.a.trim()).filter(Boolean);
  const topics = topicsOf([a1, a2, a3, ...answers].join(' '));
  const northStar = sentence(clip(a1, 18));
  const list: string[] = [`Talk with someone who has already done this: ${lowerFirst(clip(a1, 10))}`];
  if (a2) list.push(`Get advice from someone who got past this: ${lowerFirst(clip(a2, 10))}`);
  if (a3) list.push(`Make this real within 3 months: ${lowerFirst(clip(a3, 11))}`);
  if (topics[0]) list.push(TOPIC_DREAMS[topics[0]][0]);
  if (answers[0]) list.push(`Find someone who can help with this: ${lowerFirst(clip(answers[0], 10))}`);
  list.push(TOPIC_DREAMS[topics[1] ?? 'general'][0], TOPIC_DREAMS.general[1]);
  return { northStar, dreams: dedupe(list).slice(0, 5).map(mk) };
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
  people: ['Get introduced to one connector who knows the people I need', 'Meet the two people who could unlock the next step'],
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
  return [0, 1, 2].map(() => ({ id: uid('d'), text: '', category: 'general' as Topic, source: 'user_added', selected: true }));
}
