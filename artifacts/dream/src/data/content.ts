import { mulberry32, NOW } from './rng';
import { colivingDemo } from '@/lib/runtime-mode';
import { colivingOrganization } from './coliving';
import { people } from './people';
import { events } from './events';
import type { GiveCategory, ManualMatch, PlanId } from './types';

export const steps = [
  { n: '01', title: 'Guests write three Dreams and three Gives', body: 'They share what they are working toward and what they can offer someone else in the room. It takes about four minutes.' },
  { n: '02', title: 'Dream finds people who could help each other', body: 'You see suggested pairs and why they fit before anyone is introduced.' },
  { n: '03', title: 'Both guests get an introduction by email', body: 'Each person learns why the other is worth meeting. When both say yes, they can start a conversation.' },
];

export const faqs = [
  { q: 'What do my guests have to do?', a: 'Open the link you send them, write three Dreams and three Gives, and confirm their email. It takes about four minutes and there is no app to download.' },
  { q: 'Do I see the matches before guests do?', a: 'Yes. Every match lands in your review queue with the reason and a score. You can accept them one by one, accept a batch, or skip any that do not feel right.' },
  { q: 'How many people do I need?', a: 'Matching opens once 20 people have finished onboarding. Below that, the room is too small to find pairs worth making. Most dinners pass 20 within two days of sending the link.' },
  { q: 'Can it carry my brand?', a: 'The invite and onboarding screens use your logo and your color. Guests see Dream only once they are inside the app.' },
  { q: 'What happens after the event?', a: 'You get a results report: sign-ups, matches, accepted intros, and the most common Dreams in your room. Community plans keep matching every month.' },
];

export const plans: { id: PlanId; name: string; price: string; cadence: string; line: string; features: string[]; cta: string }[] = [
  {
    id: 'event',
    name: 'One event',
    price: '$3,000',
    cadence: 'flat',
    line: 'Unlimited guests, matching, introductions, and a results report.',
    features: ['Unlimited guests', 'Branded invite and onboarding', 'Match review queue', 'Introductions by text and email', 'Results report after the event'],
    cta: 'Set up your event',
  },
  {
    id: 'community',
    name: 'Community',
    price: '$100',
    cadence: 'a month',
    line: 'Ongoing matching and tracking for your members, billed per community, not per member.',
    features: ['Everything in One event', 'Monthly matching rounds', 'Member directory and tracking', 'Multiple hosts', 'Cancel any month'],
    cta: 'Start a community',
  },
];

export const comparison: { label: string; event: string | boolean; community: string | boolean }[] = [
  { label: 'Guests or members', event: 'Unlimited', community: 'Unlimited' },
  { label: 'Billing', event: '$3,000 once', community: '$100 a month' },
  { label: 'Matching rounds', event: 'Up to 3 per week', community: 'Up to 3 per week, every week' },
  { label: 'Branded invite and onboarding', event: true, community: true },
  { label: 'Review queue with scores', event: true, community: true },
  { label: 'Strictness control', event: true, community: true },
  { label: 'Introductions by text', event: true, community: true },
  { label: 'Results report', event: 'After the event', community: 'Every month' },
  { label: 'Member tracking over time', event: false, community: true },
  { label: 'Additional hosts', event: '1', community: 'Up to 5' },
];

export const giveTemplates: Record<GiveCategory, { a: string; b: string; end: string; pa: string; pb: string }> = {
  Intros: { a: 'I can introduce people to', b: 'because', end: '.', pa: 'three office managers at dental groups', pb: 'I ran ops for one for six years' },
  Advice: { a: "I've", b: 'and I can give advice on', end: '.', pa: 'negotiated eleven retail leases', pb: 'what to push back on before you sign' },
  Skills: { a: "I'm good at", b: "and I'll spend an hour helping with", end: '.', pa: 'pricing software products', pb: 'your first paid plan' },
  Space: { a: 'I have', b: 'that people here can use for', end: '.', pa: 'two free desks in a Cambridge office', pb: 'a quiet day of work each week' },
  Capital: { a: 'I invest in', b: "and I'll take a first meeting about", end: '.', pa: 'pre-seed consumer companies', pb: 'anything in food or sports' },
  Time: { a: 'I can give', b: 'to someone working on', end: '.', pa: 'two hours a month', pb: 'their first hire or first customer' },
};

const defaultOrganization = {
  name: 'Harbor House Community',
  owner: 'Celia Marchetti',
  email: 'celia@harborhouse.co',
};
export const organization = colivingDemo ? colivingOrganization : defaultOrganization;

const r = mulberry32(99);
export const invoices = Array.from({ length: 7 }, (_, i) => {
  const d = new Date(NOW);
  d.setMonth(d.getMonth() - i);
  d.setDate(1);
  const isEvent = i === 3;
  return {
    id: `INV-${2041 - i}`,
    date: d.toISOString(),
    description: isEvent ? 'One event: The Long Table' : 'Community: Halyard Alumni Network',
    amount: isEvent ? 3000 : 100,
    status: i === 0 ? 'Due' : 'Paid',
    card: `Visa ending ${4200 + Math.floor(r() * 90)}`,
  };
});

export const organizerBoard = [
  { name: 'Celia Marchetti', org: 'The Long Table', intros: 58 },
  { name: 'Dev Anand', org: 'Foundry Cohort 11', intros: 51 },
  { name: 'Hollis Grant', org: 'Halyard Alumni Network', intros: 34 },
  { name: 'Renata Iwu', org: 'Art of Mondays', intros: 29 },
  { name: 'Josh Pellerin', org: 'KINN', intros: 22 },
  { name: 'Aiko Brandt', org: 'Founder Space', intros: 20 },
  { name: 'Sal Okoro', org: 'EF', intros: 12 },
];

export const MANUAL_SEED: ManualMatch[] = (colivingDemo ? [] : [
  [people[14], people[95], 'Hollis Grant'],
  [people[40], people[3], 'Dream team'],
  [people[61], people[102], 'Dream team'],
  [people[8], people[77], 'Dev Anand'],
]).map(([a, b, by], i) => ({
  id: `mm-seed-${i}`,
  aId: (a as (typeof people)[number]).id,
  bId: (b as (typeof people)[number]).id,
  intro: `${(a as (typeof people)[number]).name.split(' ')[0]}, meet ${(b as (typeof people)[number]).name.split(' ')[0]}. I think you two should talk this week.`,
  sentAt: new Date(NOW - (i * 31 + 5) * 3600e3).toISOString(),
  by: by as string,
}));

export const eventCount = events.length;

export const ACCENT_SWATCHES = ['#5B3FE3', '#A4482A', '#1F6B66', '#2E4A86', '#8A3B5C', '#6B5B1F'];
