import { GIVE_CATEGORIES, type DreamEvent } from './types';
import { NOW } from './rng';
import { colivingDemo } from '@/lib/runtime-mode';
import { colivingEvents } from './coliving';

const defaultEvents: DreamEvent[] = [
  {
    id: 'e1',
    token: 'long-table',
    name: 'The Long Table',
    kind: 'Dinner',
    host: 'Celia Marchetti',
    hostLine: 'I invited every one of you because someone else at this table needs exactly what you know.',
    logoText: 'LT',
    accent: '#A4482A',
    dateLabel: 'Saturday, July 18',
    location: "Edgartown, Martha's Vineyard",
    strictness: 60,
    attendeeLabel: 'guests',
    giveCategories: [...GIVE_CATEGORIES],
    active: true,
    dreamExamples: [
      { trying: 'find my first ten customers outside my own network', help: 'an intro to someone who buys what I sell' },
      { trying: 'decide whether to raise money this year or keep growing slowly', help: 'an honest hour with someone who has done both' },
      { trying: 'move my work from Boston to the Island full time', help: 'meeting people who have built a year-round business here' },
    ],
    createdAt: new Date(NOW - 30 * 86400e3).toISOString(),
  },
  {
    id: 'e2',
    token: 'foundry-11',
    name: 'Foundry Cohort 11',
    kind: 'Accelerator cohort',
    host: 'Dev Anand',
    hostLine: "I've read every application in this cohort. The fastest way through the next twelve weeks is each other.",
    logoText: 'F11',
    accent: '#1F6B66',
    dateLabel: 'June 2 to August 25',
    location: 'Kendall Square, Cambridge',
    strictness: 75,
    attendeeLabel: 'founders',
    giveCategories: ['Intros', 'Advice', 'Skills', 'Capital', 'Time'],
    active: true,
    dreamExamples: [
      { trying: 'close two design partners before demo day', help: 'an intro to a buyer in my category' },
      { trying: 'hire my first engineer without a recruiter', help: 'someone who will look at my job post and be blunt' },
      { trying: 'set pricing before we talk to investors', help: 'a call with an operator who has priced a product like ours' },
    ],
    createdAt: new Date(NOW - 60 * 86400e3).toISOString(),
  },
  {
    id: 'e3',
    token: 'halyard',
    name: 'Halyard Alumni Network',
    kind: 'Alumni community',
    host: 'Hollis Grant',
    hostLine: 'You graduated, but you did not stop needing each other. I want this network to be the first call you make.',
    logoText: 'H',
    accent: '#2E4A86',
    dateLabel: 'Ongoing, monthly rounds',
    location: 'Boston and online',
    strictness: 50,
    attendeeLabel: 'members',
    giveCategories: [...GIVE_CATEGORIES],
    active: true,
    dreamExamples: [
      { trying: 'change careers without starting over at the bottom', help: 'coffee with someone who made the same jump' },
      { trying: 'find a co-founder I already half know', help: 'meeting alumni who want to build something' },
      { trying: 'get my side project in front of real users', help: 'an intro to five people who have the problem' },
    ],
    createdAt: new Date(NOW - 120 * 86400e3).toISOString(),
  },
];
export const events = colivingDemo ? colivingEvents : defaultEvents;
