// Single source of truth for the landing page at "/".
// Every visible number, every line of copy, every placeholder and every route lives here.
// Square-bracket strings are owner placeholders and must render exactly as written.

export const IS_PRODUCTION = import.meta.env.MODE === 'production';

/** Rendering rule from spec 5.4: unverified figures never render in production. */
export const showStat = (p: { verified: boolean }) => p.verified || !IS_PRODUCTION;

export type Stat = { value: number; label: string };
export type Pilot = {
  id: string;
  eyebrow: string;
  stats: [Stat, Stat, Stat];
  caption: string;
  verified: boolean;
};

export const ROUTES = {
  home: '/',
  getStarted: '/org/events/new',
  demo: '/demo/org/events/e2?tab=people',
  bookDemo: 'mailto:hello@dream.inc?subject=Dream%20demo',
  planEvent: '/org/events/new?plan=event',
  planCommunity: '/org/events/new?plan=community',
  signIn: '/signin',
  invite: '/join',
  privacy: '/privacy',
  email: 'mailto:hello@dream.inc',
} as const;

export const NAV = {
  sections: [
    { label: 'How it works', href: '#how', id: 'how' },
    { label: 'Pricing', href: '#pricing', id: 'pricing' },
    { label: 'Customers', href: '#customers', id: 'customers' },
  ],
  signIn: 'Sign in',
  invite: 'Have an invite? Open it',
  getStarted: 'Get started',
  menuOpen: 'Open menu',
  menuClose: 'Close menu',
};

// Owner confirmation pending (spec 2.3). Recorded pilot result is 32 of 34; canvas shows 3221 of 3429.
export const HERO_PROOF = { accepted: 32, total: 34, verified: false };

export const PREVIEW_NOTICE =
  'Preview only: pilot figures, partner names and the organizer example are awaiting owner confirmation. Unconfirmed figures are hidden in production.';

export const HERO = {
  eyebrow: 'For community and event organizers',
  h1Lead: 'The right people are already in the room.',
  h1Accent: 'Now your people can find them.',
  // Kept in full pending the owner decision in spec 6.1. Shorter option is stored below.
  lead:
    'Dream matches the people in your organization, network, membership club, or event based on what they most want and the skills, opportunities, or physical things they can offer others. Then it makes the introduction.',
  leadShortOption:
    'Dream matches your members by what they want and what they can offer, then makes the introduction.',
  primary: 'Get started',
  secondary: 'Explore the demo',
  proofSuffix: 'across our first two pilots.',
  srDescription:
    'Example: an organizer approves a suggested introduction between two members, and both are notified.',
};

export const HERO_VISUAL = {
  url: 'dream.inc/org/rinn-dinner/matches',
  org: { initial: 'R', name: 'RINN Founders Dinner', members: 64, meta: 'members joined · matching on', action: 'Run matching' },
  tabs: [
    { label: 'Suggested', count: 12 },
    { label: 'Approved', count: 8 },
    { label: 'Introduced', count: 6 },
  ],
  featured: {
    a: { initials: 'MA', tone: 'terracotta' },
    b: { initials: 'DK', tone: 'sage' },
    names: 'Maya Alvarez and Dan Kim',
    fit: 'Strong fit',
    reason:
      'Maya wants her first 10 dental office customers. Dan ran operations at a 40-location dental group and offered to introduce three office managers.',
    approve: 'Approve introduction',
    skip: 'Skip',
  },
  rows: [
    { names: 'Priya Shah and Leo Grant', topic: 'first engineering hire', fit: 'Strong fit', tone: 'good' },
    { names: 'Sam Okafor and Ada Chen', topic: 'seed deck feedback', fit: 'Good fit', tone: 'warn' },
  ],
  toast: 'Introduction sent to Maya and Dan',
  sampleLabel: 'Sample data',
};

export const STATEMENT_EYEBROW = 'What Dream does';
export const STATEMENT =
  'Dream matches the people in your organization, network, membership club, or event based on what they most want and the skills, opportunities, or physical things they can offer others. Then it makes the introduction.';

// Permission for each name is unconfirmed. Names render as text in preview only.
export const PILOT_LOGOS = { eyebrow: 'Piloted with', names: ['EF', 'KINN', 'Najoh.ai', 'USC'], permissionConfirmed: false };

export const WHY = {
  eyebrow: 'Why it matters',
  h2: 'Everyone has the right to dream. No community has been given the tools to help.',
  body1:
    'Your members want things, and they can offer things. But nothing connects the two, so networking stays random: people meet whoever is standing nearest.',
  body2: 'We built Dream to match them on purpose, so you see results you can count instead of hoping.',
  walkEyebrow: 'What you walk away with',
  walkHeadline: 'Every introduction is made in your name. So is the credit.',
  walkBullets: [
    'A record of who met whom, and why',
    'What your community wants most',
    'A map of the skills, opportunities, experience, and resources your members can offer each other',
    'A reason for members to come back',
    'Members who can point to what their membership gave them',
    'Opportunities and memories made through you, tracked from first intro to outcome',
    'A new source of value you can charge for',
  ],
  pendingNote: 'Pilot figures pending owner confirmation.',
};

export const PILOTS: Pilot[] = [
  {
    id: 'ef',
    eyebrow: 'EF demo · 2026',
    // VERIFY: recorded 37 / 12 / 12. Canvas shows 37 / 22 / 21.
    stats: [
      { value: 37, label: 'sign-ups' },
      { value: 12, label: 'matches' },
      { value: 12, label: 'intros accepted' },
    ],
    caption: 'Dream opened doors for EF founders that the program could never have arranged by hand.',
    verified: false,
  },
  {
    id: 'mv',
    eyebrow: "Martha's Vineyard pool party · 2026",
    // VERIFY: recorded 67 / 22 / 20. Canvas shows 67 / 59 / 40. Caption needs survey data.
    stats: [
      { value: 67, label: 'sign-ups' },
      { value: 22, label: 'matches' },
      { value: 20, label: 'intros accepted' },
    ],
    caption:
      'Guests rated this year above every year before it. For the first time, they could name exactly what they left with, and it keeps paying off.',
    verified: false,
  },
];

export type Actor = 'You' | 'Members' | 'Dream';
export type Step = { id: string; n: string; actor: Actor; time?: string; title: string; body: string[]; stage: StepStage };
export type StepStage = { kind: string; url?: string; caption: string; lines: string[]; sample?: boolean };

export const HOW = {
  eyebrow: 'How it works',
  h2Line1: 'You send one invite link and approve the matches.',
  h2Line2: 'Dream does the rest.',
};

export const STEPS: Step[] = [
  {
    id: 'invite', n: '01', actor: 'You', time: 'Under 2 minutes',
    title: 'Create your community and one invite link',
    body: [
      'Name your event or community, add your logo and colors, and Dream gives you one invite link. Share it anywhere: email, a group chat, a slide on stage. Everyone who joins through it gets matched.',
    ],
    stage: {
      kind: 'Invite page', url: 'dream.inc/j/rinn-dinner',
      caption: 'Example invite page for RINN Founders Dinner, with its invite link ready to copy.',
      lines: ['RINN Founders Dinner', 'Hosted by RINN · invite only', '18 members already in', 'Join the room'], sample: true,
    },
  },
  {
    id: 'share', n: '02', actor: 'Members', time: 'Under 5 minutes',
    title: 'Members share what they really want, and what they can give',
    // Paragraph 2 (resume and LinkedIn reading) is held until that import is confirmed in product.
    body: [
      "Our onboarding is designed to draw out each member's real goals, personal and professional, in the fewest possible steps. Short prompts push past generic answers to the specific Dream behind them. Each member writes three Dreams and three Gives.",
    ],
    stage: {
      kind: 'Member onboarding',
      caption: 'Example onboarding screen where a member writes their second Dream.',
      lines: ['Dream 2 of 3', 'What do you most want right now?', "I'm looking for my first 10 dental offices to pay for our scheduling tool"],
    },
  },
  {
    id: 'find', n: '03', actor: 'Dream',
    title: "Dream finds the people who can make each other's dreams come true",
    body: [
      "Dream weighs every member's Dreams against everyone else's Gives: what they want, what they can offer, their experience, their field, and how specific each ask is. It surfaces pairs you would never have spotted and writes down why each one fits.",
      'Every pair lands in your portal, so you see the opportunities your community holds before anyone is introduced.',
    ],
    stage: {
      kind: 'Match card',
      caption: "Example match between Maya's Dream and Dan's Give, with the reason it fits.",
      lines: [
        "Her Dream: I'm looking for my first 10 dental offices to pay for our scheduling tool.",
        'His Give: I ran ops at a 40-location dental group. I can introduce three office managers.',
        'Why this fits: Dan knows the people who decide which scheduling software a dental office buys.',
      ],
    },
  },
  {
    id: 'approve', n: '04', actor: 'You',
    title: 'You decide, then they meet',
    body: [
      "You have the final say. Approve the matches that feel right, one by one or in a batch, and decline any you don't think are accurate enough.",
      "Once you approve, both members are notified, accept the introduction, and start talking in Dream's chat.",
    ],
    stage: {
      kind: 'Review list',
      caption: 'Example review queue with three approvals and one decline.',
      lines: ['Maya and Dan · dental customers', 'Priya and Leo · first engineer', 'Sam and Ada · seed deck feedback', 'Nia and Tom · pricing advice · Declined'], sample: true,
    },
  },
  {
    id: 'prove', n: '05', actor: 'You',
    title: 'Prove the value your community creates',
    body: [
      'Start with the headline numbers: sign-ups, matches, acceptance rate, conversations started. Then go deeper: member satisfaction, the Dreams that came true, the opportunities exchanged, and how members see your brand.',
      'Track all of it over time, and export a report ready for your board, your sponsors, or your next renewal conversation.',
    ],
    stage: {
      kind: 'Community report',
      caption: 'Example community report for RINN Founders Dinner.',
      lines: ['64 members', '24 matches', '92% accepted', '4.8 satisfaction / 5'], sample: true,
    },
  },
];

export const ORGANIZER = {
  eyebrow: 'From an organizer',
  exampleLabel: 'Example',
  exampleNote: 'Illustrative example. Not a real customer quote.',
  quote:
    "Members thanked us for introductions we didn't know were possible. For the first time, I can show our board exactly what membership is worth.",
  person: { initials: 'JT', name: 'Jason Turner', role: 'Community Lead, UltimateExec' },
  intro: {
    eyebrow: 'One introduction',
    avatars: [{ initials: 'RP', tone: 'lilac' }, { initials: 'MH', tone: 'sand' }],
    title: 'Rina met Marcus',
    body:
      'Rina, a VP of Product, wanted her first board seat. Marcus chairs a nonprofit board and was looking for product leadership. Three weeks after their introduction, Rina was nominated.',
    chip: 'Dream came true',
  },
};

export const PRICING = {
  eyebrow: 'Pricing',
  h2: 'Priced per room, not per head.',
  plans: [
    {
      id: 'event', eyebrow: 'One event', price: '$3,000', cadence: 'flat',
      description: 'Matching for a single gathering, plus a results report.',
      includes: ['Unlimited guests', 'Matching and introductions', 'Your name and colors on the invite', 'Results report after the event', '[Support level]'],
      cta: 'Set up your event', href: '/org/events/new?plan=event',
    },
    {
      id: 'community', eyebrow: 'Community', price: '$100', cadence: 'a month',
      description: 'Matching that keeps running as members join. Billed per community, not per member.',
      includes: ['Matching up to twice a week', 'Tracking for every member', 'Your name and colors on the invite', 'Community insights', '[Member limit, if any]'],
      cta: 'Start a community', href: '/org/events/new?plan=community',
    },
  ],
};

export const FOUNDERS = {
  eyebrow: 'Why we built Dream',
  h2: 'We kept watching the right people leave the same room without meeting.',
  // Unconfirmed. Kept for the click-to-load player in a later phase; no iframe loads now.
  videoId: 'NAiNaDbid10',
  videoVerified: false,
  thumbnailPlaceholder: '[Founder video thumbnail]',
  people: [
    { name: 'Langston Reid', role: 'Founder, product and design' },
    { name: 'Najoh Tita-Reid', role: 'Cofounder, former global CMO at Logitech' },
  ],
};

export const FAQ = {
  eyebrow: 'Questions',
  h2: 'Things organizers ask first.',
  items: [
    { id: 'faq-members', q: 'What do my members have to do?', a: 'Open your link, write three Dreams and three Gives, and confirm their email. Under five minutes, no app to download.' },
    { id: 'faq-review', q: 'Do I see the matches before my members do?', a: "Yes. Every match lands in your review queue with the reason behind it. Approve them one by one, approve a batch, or decline any that don't feel right." },
    { id: 'faq-size', q: 'How many people do I need?', a: 'Matching opens once 20 people have finished onboarding. Below that, the room is too small to find pairs worth making.' },
    { id: 'faq-branding', q: 'What do my members see?', a: 'Your invite and onboarding carry your logo and colors. After that, members see their matches, introductions, and chat inside Dream.' },
    { id: 'faq-wrong', q: 'What if a match is wrong?', a: 'Decline it. Nobody is introduced until you approve.' },
    { id: 'faq-data', q: 'How is member data used?', a: '[Langston to supply: storage, who can see what, no selling of data, deletion on request.]' },
    { id: 'faq-after', q: 'What happens after the event?', a: 'You get a report of sign-ups, matches, accepted introductions, and what your community wants most. Community plans keep matching as new members join.' },
  ],
};

export const FINAL_CTA = {
  h2Lead: 'Find the introductions',
  h2Accent: 'already in your room.',
  primary: 'Get started',
  secondary: 'Book a demo',
};

export const FOOTER = {
  tagline: 'People in your room who can help each other, introduced on purpose.',
  email: 'hello@dream.inc',
  // No approved destination or route yet: rendered as plain labels.
  pendingLabels: ['LinkedIn', 'Terms'],
  privacy: 'Privacy',
  invite: 'Have an invite? Open it',
  copyright: 'Dream.inc, 2026',
};
