import { NOW } from './rng';
import { colivingDemo } from '@/lib/runtime-mode';
import { colivingThreads } from './coliving';
import { matches } from './matches';
import { ME_ID, peopleById } from './people';
import type { Message, Thread } from './types';

const replies = [
  "Yes, happy to. I've been where you are and it took me way too long to ask for help.",
  'This is a good match. Thursday after 4 works for me, or Friday morning.',
  'Glad this came through. Send me two or three dates and I will make one work.',
  'Of course. Before we talk, can you send me the one page version of what you have?',
  'Love this. I have a few names in mind already. Want me to just make the intros?',
  'Sure thing. Fair warning, I will ask a lot of questions about your numbers.',
  'Happy to help. Coffee near South Station next week?',
  'Yes. I owe the people who helped me early, so this is easy.',
];
const followups = [
  'Thursday at 4:30 is perfect. I will send a calendar invite with a short agenda.',
  'Thank you. Attaching the one pager now. The second section is the part I am least sure about.',
  'That would be amazing. Two intros would already change my month.',
  'Ask away. I would rather hear it from you than from a customer.',
  'South Station works. Tuesday at 9?',
];
const closers = [
  'Done. Invite is in. See you then.',
  'Read it. Strong start. Let us talk through section two live.',
  'Intros sent to both. Let me know how they go.',
  'Tuesday at 9 it is.',
];

const mine = matches.filter((m) => m.aId === ME_ID).slice(0, 15);

export function openingLine(firstName: string, giveShort: string, dreamShort: string): string {
  return `Hi ${firstName}. We were matched because you ${giveShort}, and I'm ${dreamShort}. Would you have 20 minutes this week?`;
}

const defaultThreads: Thread[] = mine.map((m, i) => {
  const them = peopleById[m.bId];
  const me = peopleById[ME_ID];
  const base = new Date(m.createdAt).getTime();
  const step = Math.max(20 * 60e3, Math.min(6 * 3600e3, (NOW - base) / 5));
  const msgs: Message[] = [
    { id: `${m.id}-1`, from: 'me', text: openingLine(them.name.split(' ')[0], them.giveShort, me.dreamShort), at: new Date(base + step).toISOString() },
  ];
  if (i % 5 !== 4) msgs.push({ id: `${m.id}-2`, from: 'them', text: replies[i % replies.length], at: new Date(base + step * 2).toISOString() });
  if (i % 3 === 0) msgs.push({ id: `${m.id}-3`, from: 'me', text: followups[i % followups.length], at: new Date(base + step * 3).toISOString() });
  if (i % 6 === 0) msgs.push({ id: `${m.id}-4`, from: 'them', text: closers[i % closers.length], at: new Date(base + step * 4).toISOString() });
  return {
    id: `t${String(i + 1).padStart(2, '0')}`,
    matchId: m.id,
    personId: them.id,
    unread: i % 4 === 1,
    messages: msgs,
  };
});
export const threads = colivingDemo ? colivingThreads : defaultThreads;
