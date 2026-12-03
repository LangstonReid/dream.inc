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

// Owner confirmed the currently displayed landing claims and figures.
export const HERO_PROOF = { accepted: 32, total: 34, verified: true };

export const HERO = {
  eyebrow: 'For community and event organizers',
  h1Lead: 'The right people are already in the room.',
  h1Accent: 'Now your people can find them.',
  // Kept in full pending the owner decision in spec 6.1. Shorter option is stored below.
  lead:
    "Dream matches the people in your organization's network, event, or membership club based on specific skills, opportunities, and physical things they can offer each other. Then dream facilitates the introduction.",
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
  "Dream matches the people in your organization's network, event, or membership club based on specific skills, opportunities, and physical things they can offer each other. Then dream facilitates the introduction.";

// Owner approved the pilot names displayed on the landing page.
export const ENTREPRENEURS_FIRST = { name: 'Entrepreneurs First', href: 'https://joinef.com' } as const;
export const PILOT_LOGOS = { eyebrow: 'Piloted with', names: [ENTREPRENEURS_FIRST.name, 'KINN', 'Najoh.ai', 'USC'], permissionConfirmed: true };

export const WHY = {
  eyebrow: 'Why it matters',
  h2: 'Everyone has the right to dream. No community has been given the tools to help.',
  body1:
    'Your members want things, and they can offer things. But nothing connects the two, so networking stays random: people meet whoever is standing nearest.',
  body2: 'We built Dream to match them on purpose, so you see results you can count instead of hoping.',
};

export const VALUE = {
  eyebrow: 'WHAT YOU WALK AWAY WITH',
  headline: 'Every introduction is made in your name. So is the credit.',
  cards: [
    { number: '01', icon: 'Users', title: 'Know your community', line: 'See what your members want most, and what they can offer each other.' },
    { number: '02', icon: 'LineChart', title: 'Prove your value', line: 'Every introduction tracked, from who met whom and why to what came of it.' },
    { number: '03', icon: 'Repeat', title: 'Keep members coming back', line: 'Members can point to exactly what their membership gave them.' },
    { number: '04', icon: 'BadgeDollarSign', title: 'Earn more from it', line: 'Matching becomes a member benefit you can charge for.' },
  ],
} as const;

export const PILOTS: Pilot[] = [
  {
    id: 'ef',
    eyebrow: 'Entrepreneurs First demo · 2026',
    // Displayed figures and caption confirmed by the owner.
    stats: [
      { value: 37, label: 'sign-ups' },
      { value: 12, label: 'matches' },
      { value: 12, label: 'intros accepted' },
    ],
    caption: 'Dream opened doors for Entrepreneurs First founders that the program could never have arranged by hand.',
    verified: true,
  },
  {
    id: 'mv',
    eyebrow: "Martha's Vineyard Executive Member's Club · 2026",
    // Displayed figures and caption confirmed by the owner.
    stats: [
      { value: 67, label: 'sign-ups' },
      { value: 22, label: 'matches' },
      { value: 20, label: 'intros accepted' },
    ],
    caption:
      'Guests rated this year above every year before it. For the first time, they could name exactly what they left with, and it keeps paying off.',
    verified: true,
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
  h2Lead: 'Match the dreamers and givers',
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

// ---------------------------------------------------------------------------
// Phase 2 onward: product visual content. Every name, number and label shown
// inside a mockup lives here. All of it is fictional sample data.
// ---------------------------------------------------------------------------

export const SEO = {
  title: 'Dream: match the people in your community',
  description:
    'Dream matches the people in your community by what they want and what they can offer, then makes the introduction.',
};

export const SAMPLE_LABEL = 'Sample data';

export type Tone = 'terracotta' | 'sage' | 'lilac' | 'sand';

/** Hero loop: the featured pair advances Maya and Dan, then Priya and Leo, then Sam and Ada. */
export const HERO_LOOP = {
  pairs: [
    {
      id: 'maya-dan', a: { initials: 'MA', tone: 'terracotta' as Tone }, b: { initials: 'DK', tone: 'sage' as Tone },
      names: 'Maya Alvarez and Dan Kim', short: 'Maya and Dan', topic: 'dental office customers', fit: 'Strong fit', tone: 'good',
      reason: 'Maya wants her first 10 dental office customers. Dan ran operations at a 40-location dental group and offered to introduce three office managers.',
    },
    {
      id: 'priya-leo', a: { initials: 'PS', tone: 'lilac' as Tone }, b: { initials: 'LG', tone: 'sand' as Tone },
      names: 'Priya Shah and Leo Grant', short: 'Priya and Leo', topic: 'first engineering hire', fit: 'Strong fit', tone: 'good',
      reason: 'Priya is hiring her first engineer. Leo built the first engineering team at a 30-person startup and offered to review her shortlist.',
    },
    {
      id: 'sam-ada', a: { initials: 'SO', tone: 'sage' as Tone }, b: { initials: 'AC', tone: 'terracotta' as Tone },
      names: 'Sam Okafor and Ada Chen', short: 'Sam and Ada', topic: 'seed deck feedback', fit: 'Good fit', tone: 'warn',
      reason: 'Sam is raising a seed round next month. Ada has reviewed over a hundred seed decks as a scout and offered one working session.',
    },
    {
      id: 'nia-tom', a: { initials: 'NB', tone: 'sand' as Tone }, b: { initials: 'TR', tone: 'lilac' as Tone },
      names: 'Nia Brooks and Tom Ruiz', short: 'Nia and Tom', topic: 'pricing advice', fit: 'Good fit', tone: 'warn',
      reason: 'Nia is setting prices for her first paid plan. Tom ran pricing at two subscription companies.',
    },
  ],
  /** Tab counts at rest, after the first approval, after the second approval. */
  counts: [
    { suggested: 12, approved: 8, introduced: 6 },
    { suggested: 11, approved: 9, introduced: 6 },
    { suggested: 10, approved: 10, introduced: 6 },
  ],
  approved: 'Approved',
  toastPrefix: 'Introduction sent to',
};

export const INVITE_VISUAL = {
  url: 'dream.inc/j/rinn-dinner',
  initial: 'R',
  name: 'RINN Founders Dinner',
  host: 'Hosted by RINN · invite only',
  avatars: ['terracotta', 'sage', 'lilac', 'sand'] as Tone[],
  membersIn: 18,
  membersSuffix: 'members already in',
  join: 'Join the room',
  popoverTitle: 'Invite link',
  link: 'dream.inc/j/rinn-dinner',
  copy: 'Copy',
  copied: 'Copied',
  // Org color cycle: green, navy, burgundy, then settles on green.
  swatches: { green: '#1F3A2E', navy: '#22305A', burgundy: '#5A1F2B' },
  sr: 'Example: the invite page for RINN Founders Dinner, with its single invite link copied and ready to share.',
};

export const ONBOARDING_VISUAL = {
  initial: 'R',
  org: 'RINN Founders Dinner',
  segments: 6,
  filled: 2,
  label: 'Dream 2 of 3',
  prompt: 'What do you most want right now?',
  answer: "I'm looking for my first 10 dental offices to pay for our scheduling tool",
  chips: ['Customers', 'Funding', 'Hiring', 'Advice'],
  selectedChip: 'Customers',
  /** The Customers chip selects once this word has been typed. */
  chipTrigger: 'offices',
  // Honest background row: a member adds a résumé. Not a connected-account claim.
  background: { idle: 'Add your résumé (optional)', done: 'Résumé added', file: 'maya-alvarez-resume.pdf' },
  next: 'Next',
  sr: 'Example: a member writes their second Dream in the onboarding flow and picks the Customers category.',
};

export const MATCH_VISUAL = {
  head: 'New match',
  fit: 'Strong fit',
  a: {
    initials: 'MA', tone: 'terracotta' as Tone, name: 'Maya Alvarez', role: 'Founder, Chairside', label: 'Her Dream',
    quote: "I'm looking for my first 10 dental offices to pay for our scheduling tool.",
  },
  b: {
    initials: 'DK', tone: 'sage' as Tone, name: 'Dan Kim', role: 'Former VP of Operations', label: 'His Give',
    quote: 'I ran ops at a 40-location dental group. I can introduce three office managers.',
  },
  signals: ['Same industry', 'Direct decision makers', 'Specific ask', 'Ready to help now'],
  whyLabel: 'Why this fits:',
  why: 'Dan knows the people who decide which scheduling software a dental office buys.',
  sr: "Example: Dream pairs Maya's Dream with Dan's Give and writes down why the pair fits.",
};

export const APPROVE_VISUAL = {
  selectedSuffix: 'selected',
  approveLabel: (n: number) => (n === 1 ? 'Approve 1 introduction' : `Approve ${n} introductions`),
  rows: [
    { id: 'maya-dan', names: 'Maya and Dan', topic: 'dental customers', fit: 'Strong fit', tone: 'good', decline: false },
    { id: 'priya-leo', names: 'Priya and Leo', topic: 'first engineer', fit: 'Strong fit', tone: 'good', decline: false },
    { id: 'sam-ada', names: 'Sam and Ada', topic: 'seed deck feedback', fit: 'Good fit', tone: 'warn', decline: false },
    { id: 'nia-tom', names: 'Nia and Tom', topic: 'pricing advice', fit: 'Good fit', tone: 'warn', decline: true },
  ],
  declined: 'Declined',
  chat: {
    avatars: [{ initials: 'MA', tone: 'terracotta' as Tone }, { initials: 'DK', tone: 'sage' as Tone }],
    title: 'Maya and Dan',
    sub: 'Introduced by RINN',
    maya: 'Hi Dan, thanks for accepting. Could I walk you through Chairside this week?',
    dan: "Happy to. I'll loop in two office managers after.",
  },
  sr: 'Example: an organizer approves three suggested introductions, declines one, and two members start a chat.',
};

export const REPORT_VISUAL = {
  title: 'Community report',
  subtitle: 'RINN Founders Dinner · sample data',
  export: 'Export PDF',
  tabs: ['Overview', 'Deep dive', 'Members'],
  kpis: [
    { id: 'members', value: 64, decimals: 0, suffix: '', label: 'members', accent: false },
    { id: 'matches', value: 24, decimals: 0, suffix: '', label: 'matches', accent: false },
    { id: 'accepted', value: 92, decimals: 0, suffix: '%', label: 'accepted', accent: true },
    { id: 'satisfaction', value: 4.8, decimals: 1, suffix: '', label: 'satisfaction / 5', accent: false },
  ],
  lineTitle: 'Intros accepted by week',
  /** Cumulative intros accepted per week. Sample data. */
  weekly: [2, 5, 7, 11, 14, 18, 22],
  barsTitle: 'Top Dreams',
  bars: [
    { label: 'Fundraising', value: 17 },
    { label: 'First customers', value: 13 },
    { label: 'Hiring', value: 9 },
  ],
  outcomes: ['9 Dreams marked come true', '31 opportunities exchanged', '+18 brand sentiment'],
  sr: 'Example: a community report with members, matches, acceptance rate, satisfaction, weekly accepted introductions and the most common Dreams.',
};

// ---------------------------------------------------------------------------
// Phase 3 and 4: interaction copy.
// ---------------------------------------------------------------------------

export const HOW_RAIL = { label: 'How it works steps', stepLabel: (i: number, title: string) => `Step ${i}: ${title}` };

export const VIDEO = {
  title: 'Why we built Dream, with Langston Reid and Najoh Tita-Reid',
  playLabel: 'Play video: Why we built Dream, with Langston Reid and Najoh Tita-Reid',
  embed: (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1`,
  posterNote: 'Video loads from YouTube only when you press play.',
};

/**
 * Carousel slides. Every quote is a clearly labeled example, not a customer quote.
 * Attribution on slides 2 to 5 is a role only, so no fictional person is presented as real.
 * Each introduction story is fictional and continues the RINN sample cast used across the page.
 */
export const QUOTE_SLIDES = [
  {
    id: 'board',
    quote: ORGANIZER.quote,
    person: { initials: ORGANIZER.person.initials, name: ORGANIZER.person.name, role: ORGANIZER.person.role },
    intro: ORGANIZER.intro,
  },
  {
    id: 'overnight',
    quote: 'I used to spend two weeks matching people by hand. Dream did it overnight, and did it better.',
    person: { initials: 'PD', name: 'Program director', role: 'Founder dinner series' },
    intro: {
      eyebrow: 'One introduction', avatars: [{ initials: 'MA', tone: 'terracotta' }, { initials: 'DK', tone: 'sage' }],
      title: 'Maya met Dan',
      body: 'Maya needed her first dental office customers. Dan introduced three office managers he worked with for years. Two of them started a trial.',
      chip: 'Dream came true',
    },
  },
  {
    id: 'reason',
    quote: "Every intro came with a reason. That's why people actually took the meeting.",
    person: { initials: 'CM', name: 'Community manager', role: 'Founder network' },
    intro: {
      eyebrow: 'One introduction', avatars: [{ initials: 'PS', tone: 'lilac' }, { initials: 'LG', tone: 'sand' }],
      title: 'Priya met Leo',
      body: 'Priya was hiring her first engineer. Leo had built a team from zero and reviewed her shortlist. She made the hire a month later.',
      chip: 'Dream came true',
    },
  },
  {
    id: 'wants',
    quote: 'We finally know what our community wants, not what we guessed it wants.',
    person: { initials: 'ED', name: 'Executive director', role: 'Professional association' },
    intro: {
      eyebrow: 'One introduction', avatars: [{ initials: 'SO', tone: 'sage' }, { initials: 'AC', tone: 'terracotta' }],
      title: 'Sam met Ada',
      body: 'Sam was raising a seed round. Ada had reviewed a hundred decks and gave him one working session. He rewrote his story that week.',
      chip: 'Opportunity exchanged',
    },
  },
  {
    id: 'renewals',
    quote: 'Renewals were easy this year. Members could point to what we did for them.',
    person: { initials: 'MD', name: 'Membership lead', role: 'Membership club' },
    intro: {
      eyebrow: 'One introduction', avatars: [{ initials: 'NB', tone: 'sand' }, { initials: 'TR', tone: 'lilac' }],
      title: 'Nia met Tom',
      body: 'Nia was pricing her first paid plan. Tom had run pricing at two subscription companies. They met twice, and her plan launched on time.',
      chip: 'Dream came true',
    },
  },
] as const;

export const CAROUSEL = {
  label: 'Organizer examples',
  prev: 'Previous example',
  next: 'Next example',
  slideLabel: (i: number, n: number) => `${i} of ${n}`,
};

export const PRICING_FIT = {
  legend: 'Which fits you?',
  options: [
    { id: 'event', label: "I'm running one event" },
    { id: 'community', label: 'I run an ongoing community' },
  ],
};

export const CONSTELLATION = { dots: 40, fps: 30, radius: 12, minPeriod: 8, maxPeriod: 14 };

/** Verified production root (deployment lookup). Used only for landing canonical and og:url. */
export const SITE_URL = 'https://live.dream.inc';
