import type { DemoRole } from './demo-config';
import { tourSteps } from './demo-config';
import { colivingGuideQuestions, type GuideContext } from './coliving-guide-data';

/**
 * Shared walkthrough model for both demo packs.
 * A step is one stable page section. Each step has one to three beats; a beat moves the cursor
 * to an exact element inside that section and may click or type into it when Next runs.
 *
 * Selector conventions:
 *  - `section` starting with "^" means target.closest(rest).
 *  - `{row}` inside a selector is replaced with the match row pinned by a `pinRow` beat.
 *  - A missing `section` is resolved from the target by geometry (never main or body).
 */
export type BeatAction = 'point' | 'click' | 'type';
export type Beat = {
  id: string; title: string; body: string; target: string; section?: string;
  action?: BeatAction; text?: string; fallback?: string; pinRow?: boolean;
};
export type WalkStep = {
  id: string; chapter: number; route: string; screen?: string; fits: string;
  beats: Beat[]; kind?: 'beats' | 'story' | 'closing'; title?: string; body?: string;
};
export type Walkthrough = { role: DemoRole; chapters: string[]; steps: WalkStep[] };

const at = (n: string) => `[data-tour="${n}"]`;
const RESIDENT_CHAPTERS = ['Join', 'Share', 'Match', 'Meet', 'Grow'];
const TEAM_CHAPTERS = ['Invite', 'Understand', 'Introduce', 'Measure', 'Share'];

export const STORY_LINES = [
  'Residents share what they hope for and what they can offer.',
  'Dream introduces two people who can help each other.',
  'Both say yes before anything is shared.',
  'They meet, in the house or beyond it.',
  'The team sees what residents need next.',
];

const story = (chapter: number, route: string): WalkStep => ({
  id: 'together', chapter, route, kind: 'story', fits: 'Sharing, introductions and conversations keep this loop going.',
  title: 'How it comes together', body: 'One small loop, repeated every week, is how a house starts to feel like home.', beats: [],
});
const closing = (chapter: number, route: string): WalkStep => ({
  id: 'closing', chapter, route, kind: 'closing', fits: '',
  title: 'Try it with your house', body: 'Start a free pilot with one house, with about a week to get ready.', beats: [],
});

const careerGap = (c: GuideContext) => `Career introductions are wanted by ${c.careerWanted ?? 8} residents and offered by ${c.careerOffered ?? 1}. The team can invite more career mentors.`;
const chartRow = (label: string) => `${at('guide-supply-demand')} li[aria-label^="${label}:"]`;
const chartValue = (label: string, side: 'wanted' | 'offered') => {
  const edge = side === 'wanted' ? 'first' : 'last';
  // The supply bar leaves the cursor body clear of other rows' trailing numbers.
  return `${chartRow(label)} > span:${edge}-child > span:first-child`;
};

function residentTour(c: GuideContext): Walkthrough {
  const e = c.eventId ?? 'e1';
  const onboard = (t: string) => `/onboard?e=${e}&tour=${t}`;
  const thread = c.threadId ? `/messages/${c.threadId}` : '/messages';
  const steps: WalkStep[] = [
    { id: 'invite', chapter: 0, screen: 'res-invite', route: `/i/${c.token ?? 'willow-house'}?welcome=1`, fits: 'Everything starts here, when residents join their community.', beats: [
      { id: 'welcome', title: 'An invitation to belong', body: 'Maya opens her house link and sees who lives here, before she shares anything.', target: at('guide-invite'), section: `^[data-guide-card], section, .card` },
      { id: 'begin', title: 'A welcome without the awkwardness', body: 'Maya can share a little about herself before meeting anyone, giving her neighbours a reason to say hello.', target: '[data-testid="button-continue"]', section: `^[data-guide-card], section, .card` },
    ] },
    { id: 'questions', chapter: 0, screen: 'res-dreams', route: onboard('dreams'), fits: 'Sharing their hopes gives residents a starting point for introductions.', beats: [
      { id: 'choices', title: 'Gentle guided questions', body: 'Maya picks what is true for her right now. Four short questions, no blank page.', target: `${at('guided-questions')} [role="group"]`, section: at('guided-questions') },
      { id: 'words', title: 'In her own words', body: 'A line of her own makes her hopes specific, which makes better introductions.', target: at('guide-dream-context'), section: at('guided-questions'), action: 'type', text: 'Three weeks in Brussels, keen to find neighbours to run with before work.' },
    ] },
    { id: 'dreams', chapter: 1, screen: 'res-review', route: onboard('review'), fits: 'Specific Dreams help neighbours recognise how they can help.', beats: [
      { id: 'three', title: 'Her three Dreams', body: 'Her answers become three specific Dreams. She keeps, edits or replaces any of them.', target: `${at('guide-review-dreams')} > *:first-child`, section: at('guide-review-dreams') },
      { id: 'more', title: 'Specific beats vague', body: 'Each Dream names something a neighbour could actually help with this month.', target: `${at('guide-review-dreams')} > *:nth-child(2)`, section: at('guide-review-dreams') },
    ] },
    { id: 'gives', chapter: 1, screen: 'res-gives', route: onboard('gives'), fits: 'Every offer gives someone else a reason to connect.', beats: [
      { id: 'offers', title: 'Three things she can give', body: 'Maya shares three offers she would enjoy making. Small, specific help makes it easier for neighbours to ask.', target: `${at('guide-gives')} > *:first-child`, section: at('guide-gives') },
      { id: 'small', title: 'Small offers count', body: 'Ordinary offers like a running route or a recipe can be exactly what a new neighbour needs.', target: `${at('guide-gives')} > *:nth-child(2)`, section: at('guide-gives') },
    ] },
    { id: 'matches', chapter: 2, screen: 'res-matches', route: '/matches', fits: 'Dream turns residents’ hopes and offers into useful introductions.', beats: [
      { id: 'list', title: 'Her introductions', body: 'Maya meets neighbours whose offers fit her hopes, and people who could use her help.', target: `${at('guide-match-list')} > *:first-child`, section: at('guide-match-list') },
    ] },
    { id: 'reason', chapter: 2, screen: 'res-matches', route: '/matches/cg-e1-maya-portfolio', fits: 'A clear reason helps both people decide whether to meet.', beats: [
      { id: 'why', title: 'A reason, in plain words', body: 'Owen can review Maya’s portfolio, helping her take the next step into product design.', target: at('guide-intro-reason'), section: at('intro-consent') },
      { id: 'both', title: 'The help she was hoping for', body: 'Maya needs an honest portfolio review, and Owen offers exactly that kind of feedback.', target: at('guide-intro-entries'), section: at('intro-consent') },
    ] },
    { id: 'yes', chapter: 2, screen: 'res-matches', route: '/matches/cg-e1-maya-portfolio', fits: 'Residents stay in control of who they connect with.', beats: [
      { id: 'say', title: 'Maya says yes', body: 'Nothing is shared until both people agree. Owen already has, so this opens the introduction.', target: at('guide-intro-yes'), section: at('intro-consent'), action: 'click', fallback: at('guide-intro-outcome') },
      { id: 'open', title: 'The introduction opens', body: 'Maya and Owen can now arrange a time to talk, knowing they both want the introduction.', target: at('guide-intro-outcome'), section: at('intro-consent') },
    ] },
    { id: 'conversation', chapter: 3, screen: 'res-messages', route: thread, fits: 'Introductions become real connections when people start talking.', beats: [
      { id: 'why', title: 'A shared starting point', body: 'Maya and Owen share a clear reason to talk, so neither has to start from scratch.', target: `${at('conversation')} details`, section: `${at('conversation')} section.card` },
      { id: 'write', title: 'A first hello', body: 'A short hello turns a useful introduction into a plan to meet.', target: at('guide-composer'), section: at('composer'), action: 'type', text: 'Hi Owen, would Saturday morning at the café downstairs suit you?' },
    ] },
    { id: 'profile', chapter: 4, screen: 'res-profile', route: '/profile', fits: 'Current profiles help the next introduction stay useful.', beats: [
      { id: 'dreams', title: 'Dreams can change', body: 'When one Dream is met, Maya edits it or writes a new one.', target: '[data-testid="card-dream-0-edit"]', fallback: '[data-testid="card-dream-0-input"]', section: 'section[aria-labelledby="h-dreams"]', action: 'click' },
      { id: 'gives', title: 'So can her Gives', body: 'As she learns new things, her offers grow with her.', target: '[data-testid="card-give-0-edit"]', fallback: '[data-testid="card-give-0-input"]', section: 'section[aria-labelledby="h-gives"]', action: 'click' },
      { id: 'update', title: 'A useful offer, kept current', body: 'Maya adds a small offer she can make this week. Her profile changes with her.', target: '[data-testid="card-give-0-input"]', section: '[data-testid="card-give-0"]', action: 'type', text: 'I can help a new neighbour practise French over coffee on Saturday.' },
    ] },
    { id: 'beyond', chapter: 4, screen: 'res-matches', route: '/matches', fits: 'The wider network brings help from other houses and alumni.', beats: [
      { id: 'house', title: 'Another Linden house', body: 'Ruby lives at Cedar House and made the same career move. Maya can find help beyond her own house.', target: '[data-testid="demo-match-cg-e2-maya-cedar"]', section: at('guide-match-list'), fallback: `${at('guide-match-list')} > *:nth-child(2)` },
      { id: 'alumni', title: 'Alumni stay in reach', body: 'Sana lived at Willow and now hires designers in Paris. Moving out need not mean losing touch.', target: '[data-testid="demo-match-cg-e3-maya-alumni"]', section: at('guide-match-list'), fallback: `${at('guide-match-list')} > *:last-child` },
    ] },
  ];
  return { role: 'attendee', chapters: RESIDENT_CHAPTERS, steps: [...steps, story(4, '/matches'), closing(4, '/matches')] };
}

function teamTour(c: GuideContext): Walkthrough {
  const room = `/org/events/${c.eventId ?? 'e1'}`;
  const row = `${at('guide-match-row')}:has(${at('waiting-suggestion-accept')})`;
  const pinned = `${at('guide-match-row')}[data-guide-match-id="{row}"]`;
  const steps: WalkStep[] = [
    { id: 'join', chapter: 0, screen: 'org-people', route: `${room}?tab=people`, fits: 'Everything starts here, when residents join their community.', beats: [
      { id: 'link', title: 'One link for the house', body: 'Put it on a poster or a welcome message. Residents join without a spreadsheet.', target: '[data-testid="button-copy-banner-link"]', section: at('guide-join-link') },
    ] },
    { id: 'people', chapter: 0, screen: 'org-people', route: `${room}?tab=people`, fits: 'A complete profile is the starting point for useful introductions.', beats: [
      { id: 'joined', title: 'Who has joined', body: 'Residents who finish sharing their Dreams and Gives are ready for useful introductions.', target: `${at('guide-people')} > *:first-child`, section: at('guide-people') },
      { id: 'complete', title: 'How far they got', body: 'Residents in the network have shared their Dreams and Gives. The rest may need a nudge.', target: `${at('guide-people')} > *:nth-child(2)`, section: at('guide-people') },
    ] },
    { id: 'residents', chapter: 1, screen: 'org-people', route: `${room}?tab=people`, fits: 'Understanding both sides helps the team make useful introductions.', beats: [
      { id: 'dreams', title: 'What residents hope for', body: 'Residents describe what would make life here better, giving the team something specific to act on.', target: at('guide-person-dreams'), section: at('guide-people-list') },
      { id: 'gives', title: 'What they can give', body: 'Neighbours already offer useful help, from portfolio feedback to a spare seat at Sunday dinner.', target: at('guide-person-gives'), section: at('guide-people-list') },
    ] },
    { id: 'suggestions', chapter: 2, screen: 'org-matches', route: `${room}?tab=matches`, fits: 'The team chooses which introductions are worth offering.', beats: [
      { id: 'score', title: 'A suggested introduction', body: 'A higher score means a closer fit between one resident’s Dream and another’s Give.', target: `${row} ${at('guide-match-score')}`, section: `^${at('guide-match-row')}`, pinRow: true, fallback: `${at('guide-match-row')} ${at('guide-match-score')}` },
      { id: 'reason', title: 'With a reason', body: 'One resident needs something specific that another can offer. The team checks that the introduction would be useful.', target: `${pinned} ${at('guide-match-reason')}`, section: pinned },
      { id: 'accept', title: 'You decide', body: 'Accepting sends the invitation. Both residents still choose whether to meet.', target: `${pinned} ${at('waiting-suggestion-accept')}`, section: pinned, action: 'click', fallback: `${pinned} ${at('guide-accepted-result')}` },
    ] },
    { id: 'accepted', chapter: 2, screen: 'org-matches', route: `${room}?tab=matches`, fits: 'Residents decide together whether an introduction goes further.', beats: [
      { id: 'result', title: 'An invitation for both', body: 'Both residents get the introduction. Nothing is shared until each says yes.', target: `${pinned} ${at('guide-accepted-result')}`, section: pinned, fallback: at('guide-accepted-result') },
    ] },
    { id: 'gap', chapter: 3, screen: 'org-insights', route: `${room}?tab=analytics`, fits: 'This is how the team decides what to organise next.', beats: [
      { id: 'wanted', title: 'Where help is missing', body: careerGap(c), target: chartValue('Career introductions', 'wanted'), section: at('guide-supply-demand') },
      { id: 'offered', title: 'Help already in the house', body: 'Language exchange has plenty of offers, so residents can practise together without bringing someone in.', target: chartValue('Language exchange', 'offered'), section: at('guide-supply-demand') },
    ] },
    { id: 'attention', chapter: 3, screen: 'org-insights', route: `${room}?tab=analytics`, fits: 'A little support helps more residents take part in the community.', beats: [
      { id: 'who', title: 'Who needs a hello', body: 'A friendly hello can help residents who have not heard back or found their first introduction.', target: `${at('guide-attention')} :is(li, p):not(.caption)`, section: at('guide-attention') },
    ] },
    { id: 'contributors', chapter: 3, screen: 'org-insights', route: `${room}?tab=analytics`, fits: 'Recognising helpful neighbours keeps the community welcoming.', beats: [
      { id: 'ambassadors', title: 'People who make room', body: 'House ambassadors welcome neighbours and help introductions turn into friendships. Their contribution deserves a thank you.', target: `${at('guide-contributors')} .badge`, section: at('guide-contributors'), fallback: `${at('guide-contributors')} li` },
    ] },
    { id: 'impact', chapter: 4, screen: 'org-impact', route: '/org/analytics', fits: 'Shared results help the team support the community together.', beats: [
      { id: 'download', title: 'An impact report', body: 'Owners can see conversations and useful introductions without reading anyone’s private messages.', target: '[data-testid="button-download-report"]', section: `^${at('impact-export')}` },
      { id: 'share', title: 'A story for the team', body: 'Colleagues can see how the house is connecting without needing access to residents’ private details.', target: '[data-testid="button-copy-share"]', section: `^${at('impact-export')}` },
    ] },
    { id: 'settings', chapter: 4, screen: 'org-settings', route: `${room}?tab=settings`, fits: 'A familiar welcome helps residents trust their first invitation.', beats: [
      { id: 'name', title: 'Your house, your name', body: 'A familiar community name helps residents trust the invitation and recognise where they belong.', target: at('guide-community-name'), section: '^form, fieldset, section, .card' },
      { id: 'brand', title: 'And your look', body: 'Your own logo makes the welcome feel familiar, from the first invitation onwards.', target: '[data-testid="button-upload-logo"]', section: '^form, fieldset, section, .card', fallback: at('guide-community-name') },
    ] },
    { id: 'create', chapter: 4, screen: 'org-new', route: '/org/events/new', fits: 'Each new house brings more neighbours into the wider network.', beats: [
      { id: 'new', title: 'Another house', body: 'Each house can welcome its own residents while staying part of the wider community.', target: at('guide-community-name'), section: '^form' },
      { id: 'save', title: 'Ready when you are', body: 'The next house can start welcoming residents as soon as its community is ready.', target: '[data-testid="button-save-event"]', section: '^form' },
    ] },
  ];
  return { role: 'organizer', chapters: TEAM_CHAPTERS, steps: [...steps, story(4, '/org/events/new'), closing(4, '/org/events/new')] };
}

/** Split copy into beats of at most 30 words, on sentence boundaries where possible. */
export function chunkWords(text: string, max = 30): string[] {
  const sentences = text.match(/[^.!?]+[.!?]*/g)?.map((x) => x.trim()).filter(Boolean) ?? [text];
  const out: string[] = [];
  let cur: string[] = [], sentenceCount = 0;
  const flush = () => { if (cur.length) out.push(cur.join(' ')); cur = []; sentenceCount = 0; };
  for (const sentence of sentences) {
    const words = sentence.split(/\s+/);
    if (cur.length + words.length > max || sentenceCount === 2) flush();
    for (let i = 0; i < words.length; i += max) {
      const part = words.slice(i, i + max);
      if (part.length === max) { flush(); out.push(part.join(' ')); } else cur.push(...part);
    }
    sentenceCount++;
  }
  flush();
  return out.length ? out.slice(0, 3) : [text];
}

/** The default pack keeps its own copy and data. Old steps map to steps of one to three point beats. */
const DEFAULT_TARGET = ['main h2', 'main h1'];
const CHAPTER_CONTEXT = {
  attendee: [
    'Everything starts here, when people join their community.',
    'Sharing hopes and offers gives people a reason to connect.',
    'Dream turns those hopes and offers into useful introductions.',
    'Introductions become real connections when people start talking.',
    'Current profiles help the next introduction stay useful.',
  ],
  organizer: [
    'Everything starts here, when people join their community.',
    'Understanding both sides helps the team make useful introductions.',
    'The team chooses which introductions are worth offering.',
    'This is how the team decides what to organise next.',
    'Shared results help the team support the community together.',
  ],
};
function defaultTour(role: DemoRole, c: GuideContext): Walkthrough {
  const old = tourSteps(role, c).filter((s) => s.kind !== 'closing');
  const chapters = role === 'organizer' ? ['Invite', 'Understand', 'Introduce', 'Measure', 'Share'] : ['Join', 'Share', 'Match', 'Meet', 'Grow'];
  const chapterByFeature: Record<string, number> = role === 'organizer'
    ? { join: 0, people: 1, matches: 2, analytics: 3, impact: 4, settings: 4 }
    : { invite: 0, draft: 1, matches: 2, yes: 2, conversation: 3, profile: 4 };
  const chapterOf = (i: number) => chapterByFeature[old[i].id] ?? 0;
  const steps: WalkStep[] = old.map((s, i) => ({
    id: s.id, chapter: chapterOf(i), screen: s.screen,
    route: s.id === 'yes' && c.personId ? `/matches/${c.personId}?event=${c.eventId ?? 'e1'}` : s.to ?? '/profile', fits: CHAPTER_CONTEXT[role][chapterOf(i)],
    beats: chunkWords(s.body || s.title).map((body, j) => ({
      id: `part-${j}`, title: s.title, body,
      target: s.id === 'conversation' ? '[data-testid="input-composer"]'
        : s.kind === 'draft' ? '[data-testid="card-dream-0"]'
        : (s.target ?? DEFAULT_TARGET).filter((t) => t !== 'main').join(', ') || DEFAULT_TARGET.join(', '),
      section: s.id === 'conversation' ? '^form' : undefined,
    })),
  }));
  const last = steps[steps.length - 1]?.route ?? '/profile';
  return { role, chapters, steps: [...steps, story(chapters.length - 1, last), closing(chapters.length - 1, last)] };
}

export function walkthroughFor(role: DemoRole, c: GuideContext, coliving: boolean): Walkthrough {
  if (!coliving) return defaultTour(role, c);
  return role === 'organizer' ? teamTour(c) : residentTour(c);
}

export type QuestionWalk = { id: string; question: string; related: [string, string]; step: WalkStep };
export function walkQuestions(role: DemoRole, c: GuideContext, coliving: boolean): QuestionWalk[] {
  if (!coliving) {
    const steps = defaultTour(role, c).steps.filter((s) => !s.kind || s.kind === 'beats');
    return steps.map((s, i) => ({
      id: s.id, question: `Show me: ${s.beats[0].title.toLowerCase()}`,
      related: [steps[(i + 1) % steps.length].id, steps[(i + steps.length - 1) % steps.length].id] as [string, string],
      step: { ...s, id: `q-${s.id}`, beats: [s.beats[0]] },
    }));
  }
  const contexts: Record<string, string> = {
    join: 'Everything starts here, when residents join their community.',
    decide: 'The team chooses which introductions are worth offering.',
    needs: 'This is how the team decides what to organise next.',
    attention: 'A little support helps more residents take part in the community.',
    share: 'Shared results help the team support the community together.',
    'new-house': 'Each new house brings more neighbours into the wider network.',
    people: 'A complete profile is the starting point for useful introductions.',
    offers: 'Every offer gives someone else a reason to connect.',
    contributors: 'Recognising helpful neighbours keeps the community welcoming.',
    helped: 'Residents’ own reports show whether introductions have been useful.',
    wants: 'Sharing their hopes gives residents a starting point for introductions.',
    why: 'A clear reason helps both people decide whether to meet.',
    yes: 'Residents stay in control of who they connect with.',
    change: 'Current profiles help the next introduction stay useful.',
    chat: 'Introductions become real connections when people start talking.',
    houses: 'The wider network brings help from other houses and alumni.',
    privacy: 'Trust helps residents share and connect on their own terms.',
    goal: 'A clear goal helps residents find the right people to meet.',
    'profile-gives': 'Current offers help neighbours find useful help.',
  };
  return colivingGuideQuestions(role, c).map((q) => ({
    id: q.id, question: q.question, related: q.related,
    step: { id: `q-${q.id}`, chapter: 0, route: q.route, fits: contexts[q.id] ?? 'Sharing hopes and offers gives people a reason to connect.', beats: [{
      id: 'answer', title: q.title, body: q.sentence,
      target: q.id === 'needs' ? chartValue('Career introductions', 'wanted') : q.target,
      section: q.target,
    }] },
  }));
}
