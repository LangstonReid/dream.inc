import type { DemoRole } from './demo-config';
import { ROLE_INFO } from './demo-config';
import { colivingGuideQuestions, type GuideContext } from './coliving-guide-data';

/**
 * Shared walkthrough model for both demo packs.
 * A tour has six content stops plus the centred story and closing cards. Resident stops have two beats.
 * Team stops also explain Gives, the accepted introduction, and community types where relevant.
 *
 * Beat semantics (the stage runs them in this order):
 *  1. The cursor glides (1100ms) to `target`, pauses 500ms, then the widget shows this beat's text.
 *  2. With `highlight`, the phrase is resolved from the live DOM first. The cursor presses and drags
 *     (900ms) across it, purple markers grow behind the real text, and the cursor rests inside the
 *     marker's lower edge. The same phrase is marked in the widget sentence.
 *  3. On Next, with `press`, the cursor clicks that real control once, the result stays visible briefly,
 *     and the tour moves on. There is no extra explanation or extra Next.
 *  4. Moving forward always clicks a real element: the next beat's `via`, or the next stop's `via`.
 *     Stops without `via` stay on the same page. A missing link shows a retry, never a silent route.
 *
 * Highlight resolution:
 *  - `phrase`: exact text that must appear in the target (case-insensitive) and in the body.
 *  - `pick`: a regex run on the target text (or on `attr`); group 1, else the whole match, is the phrase.
 *    The body then holds `{mark}`, replaced by the phrase, or by `alt` if nothing matched (no marker).
 *  - `whole`: mark the whole target as one grouped marker (chart rows only).
 *
 * Selector conventions:
 *  - `section` starting with "^" means target.closest(rest).
 *  - `{row}` is replaced with the match row pinned by a `pinRow` beat.
 *  - A route ending in "*" matches any page under it; `go` is then the concrete page for direct entry.
 *  - `route` on a beat means that beat lives on another page, reached by the beat's `via` click.
 */
export type BeatAction = 'point' | 'click' | 'type';
export type Highlight = { target: string; phrase?: string; pick?: string; attr?: string; whole?: boolean; alt?: string };
export type Via = { target: string; menu?: string };
export type Beat = {
  id: string; title: string; body: string; target: string; section?: string;
  action?: BeatAction; text?: string; fallback?: string; pinRow?: boolean;
  route?: string; go?: string; via?: Via; highlight?: Highlight; press?: string; pressNavigates?: boolean;
};
export type WalkStep = {
  id: string; chapter: number; route: string; go?: string; via?: Via; screen?: string; fits: string;
  beats: Beat[]; kind?: 'beats' | 'story' | 'closing'; title?: string; body?: string;
};
export type Walkthrough = { role: DemoRole; chapters: string[]; steps: WalkStep[] };

const at = (n: string) => `[data-tour="${n}"]`;
const navTo = (n: string): Via => ({ target: `${at(`nav-${n}`)}${n === 'my-profile' ? ', [data-testid="link-identity-mobile"]' : ''}` });
const tabTo = (n: string): Via => ({ target: at(`tab-${n}`) });
const RESIDENT_CHAPTERS = ['Join', 'Share', 'Match', 'Meet', 'Grow'];
const TEAM_CHAPTERS = ['Invite', 'Introduce', 'Understand', 'Measure', 'Grow'];
const TITLE = 'main h1';

export const STORY_LINES = [
  'Residents share what they hope for and what they can offer.',
  'Dream introduces two people who can help each other.',
  'Both say yes before anything is shared.',
  'They meet, in the house or beyond it.',
  'The team sees what residents need next.',
];

const story = (chapter: number, route: string, coliving = true): WalkStep => ({
  id: 'together', chapter, route, kind: 'story', fits: 'Sharing, introductions and conversations keep this loop going.',
  title: 'How it comes together', body: coliving ? 'One small loop, repeated every week, is how a house starts to feel like home.' : 'One small loop, repeated every week, helps people feel connected to their community.', beats: [],
});
const closing = (chapter: number, route: string, coliving = true): WalkStep => ({
  id: 'closing', chapter, route, kind: 'closing', fits: '',
  title: coliving ? 'Try it with your house' : 'Try it with your community', body: coliving ? 'Start a free pilot with one house, with about a week to get ready.' : 'Start a free pilot with one community or event, with about a week to get ready.', beats: [],
});

const chartRow = (label: string) => `${at('guide-supply-demand')} li[aria-label^="${label}:"]`;
const chartHighlight = (target: string, alt: string): Highlight => ({ target, attr: 'aria-label', pick: '(\\d+ wanted, \\d+ offered)', whole: true, alt });
const CAREER_GAP = 'Career introductions show {mark}, so invite a few more mentors.';
const waitingRow = `${at('guide-match-row')}:has(${at('waiting-suggestion-accept')})`;
const pinned = `${at('guide-match-row')}[data-guide-match-id="{row}"]`;
const REVIEW_TITLE = 'main h1, h1, #pick-title';
const GIVES_TITLE = 'main h1, h1, [data-testid="panel-gives-minimum"] p';
/** First sentence fragment of a resident's first Dream, as written. */
const FIRST_DREAM = '^\\s*(.+?(?:[.!?](?=\\s|$)|$))';
/** The reason after "For:" on a suggested match row, up to its first full stop or comma. */
const ROW_REASON = 'For:\\s*(.+?(?:[.!?](?=\\s|$)|$))';
const WEEK_TITLE = at('week-panel');
const WEEK_STATUS = `${at('week-attention')} .wp-chip`;
const PERSON_DREAM = `${at('guide-person-dreams')} ${at('guide-entry-text')}`;

/* ---------- Coliving pack: Linden Houses ---------- */

function residentTour(c: GuideContext): Walkthrough {
  const e = c.eventId ?? 'e1';
  const steps: WalkStep[] = [
    { id: 'invite', chapter: 0, screen: 'res-invite', route: `/i/${c.token ?? 'willow-house'}?welcome=1`, fits: 'Everything starts here, when residents join their community.', beats: [
      { id: 'page', title: 'An invitation to belong', body: 'Maya opens her Willow House link before sharing anything.', target: at('guide-invite') },
      { id: 'value', title: 'Small, specific asks', body: 'Three hopes, and three small ways you could help a neighbour.', target: 'main ul > li:nth-child(2)',
        highlight: { phrase: 'three small ways you could help a neighbour', target: 'main ul > li:nth-child(2)' } },
    ] },
    { id: 'share', chapter: 1, screen: 'res-review', route: `/onboard?e=${e}&tour=review`, via: { target: at('guide-go-review') }, fits: 'Specific hopes and offers give neighbours a clear reason to connect.', beats: [
      { id: 'dreams', title: 'Her three Dreams', body: 'Her answers become Dreams she can edit before anyone sees them.', target: REVIEW_TITLE, section: at('guide-review-dreams') },
      { id: 'gives', title: 'Three things she can give', body: 'Concrete Gives, like Mandarin is my first language, show neighbours what to ask.',
        route: `/onboard?e=${e}&tour=gives`, via: { target: at('guide-go-gives') }, target: GIVES_TITLE, section: at('guide-gives'),
        highlight: { phrase: 'Mandarin is my first language', target: at('guide-gives') } },
    ] },
    { id: 'matches', chapter: 2, screen: 'res-matches', route: '/matches*', go: '/matches/cg-e1-maya-portfolio', via: { target: at('guide-go-matches') }, fits: 'Dream turns residents’ hopes and offers into useful introductions.', beats: [
      { id: 'page', title: 'All her matches', body: 'Each introduction explains, in plain words, why two neighbours might help each other.', target: TITLE },
      { id: 'yes', title: 'Owen can help', body: 'Owen will give her portfolio an honest review. Maya says yes.',
        target: at('guide-intro-reason'), section: at('intro-consent'),
        highlight: { phrase: 'Owen will give her portfolio an honest review', target: at('guide-intro-reason') }, press: at('guide-intro-yes') },
    ] },
    { id: 'conversation', chapter: 3, screen: 'res-messages', route: '/messages/*', go: '/messages', via: { target: `${at('nav-messages')}, [data-testid="button-back-inbox"]` }, fits: 'Introductions become real connections when people start talking.', beats: [
      { id: 'page', title: 'Your conversations', body: 'Once both say yes, Maya and Owen share a private thread.', target: at('messages-thread'), section: at('messages-thread'),
        highlight: { target: at('messages-privacy'), phrase: 'Private. Only you and Amara can read this.' } },
      { id: 'why', title: 'Why they met', body: 'It opens with why: Maya is moving into product design.',
        target: at('messages-thread'), section: at('messages-thread') },
    ] },
    { id: 'profile', chapter: 4, screen: 'res-profile', route: '/profile', via: navTo('my-profile'), fits: 'Current profiles help the next introduction stay useful.', beats: [
      { id: 'page', title: 'My Profile', body: 'Maya keeps her Dreams and Gives here and can edit them anytime.', target: TITLE },
      { id: 'update', title: 'Offers that keep up', body: 'When offers change, she uses Edit, so ten clear slides stays true.',
        target: '[data-testid="card-give-0"]', section: 'section[aria-labelledby="h-gives"]',
        highlight: { phrase: 'ten clear slides', target: '[data-testid="card-give-0"]' } },
    ] },
    { id: 'beyond', chapter: 4, screen: 'res-matches', route: '/matches*', go: '/matches', via: navTo('matches'), fits: 'The wider network brings help from other houses and alumni.', beats: [
      { id: 'page', title: 'Beyond Willow House', body: 'Maya can meet Ruby at Cedar House and Willow alumni too.', target: TITLE },
      { id: 'alumni', title: 'Alumni stay in reach', body: 'Sana, a Willow alum in Paris, hires junior designers.',
        target: '[data-testid="demo-match-cg-e3-maya-alumni"]', section: at('guide-match-list'),
        highlight: { phrase: 'a Willow alum in Paris', target: '[data-testid="demo-match-cg-e3-maya-alumni"]' } },
    ] },
  ];
  return { role: 'attendee', chapters: RESIDENT_CHAPTERS, steps: [...steps, story(4, '/matches*'), closing(4, '/matches*')] };
}

function teamTour(c: GuideContext): Walkthrough {
  const room = `/org/events/${c.eventId ?? 'e1'}`;
  return { role: 'organizer', chapters: TEAM_CHAPTERS, steps: teamSteps(room, true) };
}

/** Both packs share the team route; only the wording and the create link differ. */
function teamSteps(room: string, coliving: boolean): WalkStep[] {
  const who = coliving ? 'residents' : 'people';
  const careerRow = coliving ? chartRow('Career introductions') : `${at('guide-supply-demand')} li:first-child`;
  const steps: WalkStep[] = [
    { id: 'people', chapter: 0, screen: 'org-people', route: `${room}?tab=people`, fits: `Everything starts here, when ${who} join their community.`, beats: [
      { id: 'page', title: 'Everyone who joined', body: `Every one of your ${who}, with Dreams and Gives side by side.`, target: TITLE },
      { id: 'dreams', title: 'What they hope for', body: coliving ? '“{mark}”' : '“{mark}.”',
        target: PERSON_DREAM, section: `^tr, li, ${at('guide-people-list')}`,
        highlight: { target: PERSON_DREAM, ...(coliving ? { phrase: 'I moved here three weeks ago and know nobody outside work.' } : { pick: '^\\s*(.+?)(?:[,;]|[.!?](?=\\s|$)|$)' }), alt: 'A clear hope, in their own words' } },
    ] },
    { id: 'matches', chapter: 1, screen: 'org-matches', route: `${room}?tab=matches`, via: tabTo('matches'), fits: 'The team chooses which introductions are worth offering.', beats: [
      { id: 'page', title: 'Suggested introductions', body: `Dream suggests introductions between ${who}; your team decides which to send.`, target: at('guide-match-overview'), section: at('guide-match-overview') },
      { id: 'accept', title: 'A reason worth accepting', body: '“{mark}”',
        target: `${waitingRow} ${at('guide-match-reason')}`, section: `^${at('guide-match-row')}`, pinRow: true,
        highlight: { target: `${pinned} ${at('guide-match-reason')}`, pick: ROW_REASON, alt: 'a clear reason' }, press: `${pinned} ${at('waiting-suggestion-accept')}` },
    ] },
    { id: 'analytics', chapter: 2, screen: coliving ? 'org-insights' : 'org-analytics', route: `${room}?tab=analytics`, via: tabTo('analytics'), fits: 'This is how the team decides what to organise next.', beats: [
      { id: 'page', title: 'Wants beside offers', body: `What ${who} want, beside what others offer, so gaps stand out.`, target: '[data-testid="card-q2"] h2', section: '[data-testid="card-q2"]' },
      { id: 'gap', title: 'Where help is thin', body: coliving ? CAREER_GAP : 'The top row shows {mark}, a signal for what to organise next.',
        target: careerRow, section: at('guide-supply-demand'), highlight: chartHighlight(careerRow, 'its wanted and offered counts') },
    ] },
    { id: 'week', chapter: 2, screen: coliving ? 'org-insights' : 'org-analytics', route: `${room}?tab=analytics`, fits: `A little support helps more ${who} take part in the community.`, beats: [
      { id: 'page', title: 'A short list this week', body: coliving ? 'Who needs a hello, and which house ambassadors help most.' : 'Who needs a hello, and which members help most.', target: WEEK_TITLE, section: WEEK_TITLE,
        highlight: { target: `${WEEK_TITLE} h2`, phrase: 'A short list for this week' } },
      { id: 'attention', title: 'Who needs attention', body: coliving ? 'Has not replied to an introduction. One friendly nudge brings a resident back in.' : 'A friendly nudge helps someone with no match yet.',
        target: at('week-attention'), section: at('week-attention'),
        highlight: { target: WEEK_STATUS, pick: '(No match yet|Waiting on a reply)' } },
    ] },
    { id: 'impact', chapter: 3, screen: 'org-impact', route: '/org/analytics', via: navTo('analytics'), fits: 'Shared results help the team support the community together.', beats: [
      { id: 'page', title: 'Did people find help?', body: `Compare every ${coliving ? 'house' : 'event'} and see whether ${who} found the help they asked for.`, target: TITLE },
      { id: 'share', title: 'Share the results', body: 'Download impact report gives your team a clear summary and share link.',
        target: '[data-testid="button-download-report"]', section: `^${at('impact-export')}`,
        highlight: { phrase: 'Download impact report', target: '[data-testid="button-download-report"]' } },
    ] },
    { id: 'create', chapter: 4, screen: 'org-new', route: '/org/events/new', via: navTo(coliving ? 'new-community' : 'new-event'), fits: `Each new ${coliving ? 'house' : 'community'} brings more ${who} into the network.`, beats: [
      { id: 'page', title: 'Set the table', body: `A new ${coliving ? 'house' : 'event'} starts here, with its own join link.`, target: TITLE },
      { id: 'save', title: 'Ready when you are', body: `Save and get link gives each ${coliving ? 'house' : 'community'} one simple invitation.`,
        target: '[data-testid="button-save-event"]', section: '^form',
        highlight: { phrase: 'Save and get link', target: '[data-testid="button-save-event"]' } },
    ] },
  ];
  return [...steps, story(4, '/org/events/new', coliving), closing(4, '/org/events/new', coliving)];
}

/* ---------- Default pack: keeps its own people and wording ---------- */

function defaultResident(c: GuideContext): Walkthrough {
  const first = ROLE_INFO.attendee.first;
  const e = c.eventId ?? 'e1';
  const steps: WalkStep[] = [
    { id: 'invite', chapter: 0, screen: 'res-invite', route: c.token ? `/i/${c.token}?welcome=1` : '/matches', fits: 'Everything starts here, when people join their community.', beats: [
      { id: 'page', title: 'An invitation, not a form', body: `${first} opens this from her invitation, before sharing anything.`, target: at('guide-invite') },
      { id: 'value', title: 'Why it is worth joining', body: 'Matches with people who can actually help, and people she can help.',
        target: 'main ul > li:first-child', highlight: { phrase: 'people who can actually help', target: 'main ul > li:first-child' } },
    ] },
    { id: 'share', chapter: 1, screen: 'res-review', route: `/onboard?e=${e}&tour=review`, via: { target: at('guide-go-review') }, fits: 'Sharing hopes and offers gives people a reason to connect.', beats: [
      { id: 'dreams', title: 'Her three Dreams', body: 'Her answers become Dreams she can edit before anyone sees them.', target: REVIEW_TITLE, section: at('guide-review-dreams') },
      { id: 'gives', title: 'And what she can give', body: 'Concrete Gives, like review pitch decks, show others what to ask.',
        route: `/onboard?e=${e}&tour=gives`, via: { target: at('guide-go-gives') }, target: GIVES_TITLE, section: at('guide-gives'),
        highlight: { phrase: 'Review pitch decks', target: at('guide-gives') } },
    ] },
    { id: 'matches', chapter: 2, screen: 'res-matches', route: '/matches*', go: '/matches', via: { target: at('guide-go-matches') }, fits: 'Dream turns those hopes and offers into useful introductions.', beats: [
      { id: 'page', title: 'All her matches', body: `${first}’s matches gather people whose offers fit her Dreams.`, target: '[data-testid="text-matches-title"]', fallback: '[data-testid="detail-match"] h2' },
      { id: 'accept', title: 'She says yes', body: '“{mark}”',
        route: '/matches/*', go: `/matches/${c.personId ?? 'p001'}?event=${e}`, via: { target: `${at('guide-match-card')}[data-guide-waiting="true"]` },
        target: '[data-testid="text-explanation"]',
        highlight: { target: '[data-testid="text-explanation"]', pick: FIRST_DREAM, alt: 'A clear reason' }, press: '[data-testid="button-accept-match"]', pressNavigates: true },
    ] },
    { id: 'conversation', chapter: 3, screen: 'res-messages', route: '/messages/*', go: '/messages', via: { target: `${at('nav-messages')}, [data-testid="button-back-inbox"]` }, fits: 'Introductions become real connections when people start talking.', beats: [
      { id: 'page', title: 'Her introductions', body: 'Every accepted introduction becomes a private conversation here.', target: at('messages-thread'), section: at('messages-thread'),
        highlight: { target: at('messages-privacy'), phrase: 'Private. Only you and Jonah can read this.' } },
      { id: 'thread', title: 'One private thread each', body: 'A conversation with {mark} stays visible only to the two of them.',
         target: at('messages-thread'), section: at('messages-thread'),
         highlight: { target: at('messages-privacy'), pick: 'Only you and (.+?) can read this' } },
    ] },
    { id: 'profile', chapter: 4, screen: 'res-profile', route: '/profile', via: navTo('my-profile'), fits: 'Current profiles help the next introduction stay useful.', beats: [
      { id: 'page', title: 'My Profile', body: `${first} keeps her Dreams and Gives here, ready to change.`, target: TITLE },
      { id: 'dreams', title: 'Dreams can change', body: 'When a Dream like raise a seed round changes, she uses Edit.',
        target: '[data-testid="card-dream-1"]', highlight: { phrase: 'raise a seed round', target: '[data-testid="card-dream-1"]' } },
    ] },
    { id: 'beyond', chapter: 4, screen: 'res-matches', route: '/matches*', go: '/matches', via: navTo('matches'), fits: 'Every community she joins widens who can help.', beats: [
      { id: 'page', title: 'Every community she joined', body: 'Her matches come from every community she joined, not just this one.', target: '[data-testid="text-matches-title"]' },
      { id: 'other', title: 'Help from another room', body: 'Some matches arrive through {mark}, another community she joined.',
        target: '[data-testid^="text-match-events-"]', section: 'section[aria-label="Your matches"]',
        highlight: { target: 'section[aria-label="Your matches"] ul', pick: '(Halyard Alumni Network|Foundry Cohort 11)', alt: 'another community' } },
    ] },
  ];
  return { role: 'attendee', chapters: RESIDENT_CHAPTERS, steps: [...steps, story(4, '/matches*', false), closing(4, '/matches*', false)] };
}

function defaultTeam(c: GuideContext): Walkthrough {
  const room = c.eventId ? `/org/events/${c.eventId}` : '/org/events/e1';
  return { role: 'organizer', chapters: TEAM_CHAPTERS, steps: teamSteps(room, false) };
}

/** Kept for older imports: split copy into beats of at most `max` words on sentence boundaries. */
export function chunkWords(text: string, max = 22): string[] {
  const sentences = text.match(/[^.!?]+[.!?]*/g)?.map((x) => x.trim()).filter(Boolean) ?? [text];
  return sentences.length ? sentences.slice(0, 2).map((s) => s.split(/\s+/).slice(0, max).join(' ')) : [text];
}

function originalWalkthrough(role: DemoRole, c: GuideContext, coliving: boolean): Walkthrough {
  if (!coliving) return role === 'organizer' ? defaultTeam(c) : defaultResident(c);
  return role === 'organizer' ? teamTour(c) : residentTour(c);
}

type TourCopy = { eyebrow: string; title: string; body: string; captionPhrase?: string };
/** Exact approved replacements, keyed by the original title. Targets and page highlights stay unchanged. */
export const TOUR_COPY_REVISIONS: Record<string, TourCopy> = {
  'An invitation, not a form': {
    eyebrow: 'Resident · Invitation', title: "Maya's invitation arrives",
    body: 'Her community organizer sent this invite by email. It opens a space where people she already knows and trusts help each other reach their biggest goals.',
  },
  'Why it is worth joining': {
    eyebrow: 'Resident · Invitation', title: 'What Maya gets from joining',
    body: 'Dream connects her with members who have the skills, contacts, and experience to move her goals forward. In return, she helps others with what she knows.',
    captionPhrase: 'move her goals forward',
  },
  'Her three Dreams': {
    eyebrow: 'Resident · Onboarding, step 1 of 2', title: 'Her three biggest Dreams',
    body: 'Maya names the three career or personal goals she most wants help with. The questions steer her past vague wishes to specific, honest ambitions she can edit before anyone sees them.',
  },
  'And what she can give': {
    eyebrow: 'Resident · Onboarding, step 2 of 2', title: 'What she can give',
    body: 'Maya lists the skills, opportunities, and support she can offer. Dream drafts these from her LinkedIn or résumé, or guides her with short questions, so each Give is concrete.',
    captionPhrase: 'skills, opportunities, and support',
  },
  'All her matches': {
    eyebrow: 'Resident · Matches page', title: 'Her Matches page',
    body: "This is Maya's home base. Every introduction her organizers approve lands here, so she can see who she's matched with and why.",
  },
  'She says yes': {
    eyebrow: 'Resident · Matches page', title: 'Why they matched',
    body: "Each match explains how this person can help with one of Maya's Dreams, or how she can help them. She reads the reason, then picks Yes to connect or Skip.",
    captionPhrase: "help with one of Maya's Dreams",
  },
  'Her introductions': {
    eyebrow: 'Resident · Messages page', title: 'Private, one-to-one messages',
    body: 'Every match Maya accepts opens a private chat here. Only she and her match can read it, so they can talk openly and trade help.',
    captionPhrase: 'Only she and her match can read it',
  },
  'My Profile': {
    eyebrow: 'Resident · My Profile', title: "Everything she's shared",
    body: 'Her Dreams, her Gives, and the personal details that help organizers find her best matches all live on this page.',
  },
  'Dreams can change': {
    eyebrow: 'Resident · My Profile', title: 'Edit anytime',
    body: 'When a goal changes, like closing her seed round, Maya taps Edit and updates it. Her profile and future matches stay current.',
    captionPhrase: 'closing her seed round',
  },
  'Every community she joined': {
    eyebrow: 'Resident · Matches page', title: 'All her communities, one list',
    body: 'Maya can belong to more than one community on Dream. Matches from all of them appear together on her Matches page.',
  },
  'Help from another room': {
    eyebrow: 'Resident · Matches page', title: 'Help from another community',
    body: 'This match came through Halyard Alumni Network, another community Maya joined. It sits in the same list, so she never has to switch spaces.',
    captionPhrase: 'another community Maya joined',
  },
  'Everyone who joined': {
    eyebrow: 'Community team · Dashboard', title: 'Your community dashboard',
    body: "Your overview of everyone who joined. See each member's Dreams and Gives side by side, plus the connections already made.",
  },
  'What they hope for': {
    eyebrow: 'Community team · Dashboard', title: 'What your members want',
    body: 'The Dreams column shows the goals your members most want help with, in their own words.',
    captionPhrase: 'their own words',
  },
  'Suggested introductions': {
    eyebrow: 'Community team · Matches tab', title: 'Where introductions happen',
    body: 'This tab is where you connect your members. Dream suggests pairs who can help each other, and your team decides which to send.',
  },
  'A reason worth accepting': {
    eyebrow: 'Community team · Matches tab', title: 'Every suggestion has a reason',
    body: 'Dream explains why each pair fits, like this one. Accept the suggestion, or make your own match by hand.',
    captionPhrase: 'why each pair fits',
  },
  'Wants beside offers': {
    eyebrow: 'Community team · Analytics tab', title: 'What your community needs',
    body: 'This tab shows what members want most next to what they offer. Use it to plan events and programs around what your people actually need.',
  },
  'Where help is thin': {
    eyebrow: 'Community team · Analytics tab', title: 'How to read the chart',
    body: 'Each row is a topic. One bar counts members asking for help, the other counts members offering it. Top row: 9 asking, 4 offering, a clear theme for your next event.',
    captionPhrase: '9 asking, 4 offering',
  },
  'A short list this week': {
    eyebrow: 'Community team · Analytics tab', title: "This week's short list",
    body: "See who hasn't been matched yet and which members have helped others the most. It shows you where to spend your time this week.",
    captionPhrase: 'this week',
  },
  'Who needs attention': {
    eyebrow: 'Community team · Analytics tab', title: 'Members still waiting',
    body: 'Everyone here is still waiting. Tap Find a match to pair someone new, or Send reminder when an introduction is waiting on a reply.',
    captionPhrase: 'still waiting',
  },
  'Did people find help?': {
    eyebrow: 'Community team · Analytics page', title: 'A page just for analytics',
    body: "Beyond each community's tab, you get a full Analytics page. Compare cohorts, events, and communities to see where people found the help they asked for.",
  },
  'Share the results': {
    eyebrow: 'Community team · Analytics page', title: 'Share the results',
    body: 'Download impact report gives your team a clear summary and share link.',
  },
  'Set the table': {
    eyebrow: 'Community team · New community', title: 'Start a new community',
    body: 'Create a home for a long-running community, a cohort, or a one-time event. Each gets its own join link.',
  },
  'Ready when you are': {
    eyebrow: 'Community team · New community', title: 'Save and share your link',
    body: 'Press Save and get link to create your community and its sign-up form. Copy the link and send it to your members.',
  },
};

const COLIVING_CHART_COPY = 'Each row is a topic. One bar counts members asking for help, the other counts members offering it. Career introductions: 8 asking, 1 offering, a clear theme for your next event.';

const teamAdditions = (coliving: boolean): Record<string, { after: string; beat: Beat; eyebrow: string }> => ({
  people: { after: 'dreams', eyebrow: 'Community team · Dashboard', beat: {
    id: 'gives', title: 'What your members offer',
    body: `The Gives column shows the skills, opportunities, and support members have offered others, like “${coliving ? 'ten clear slides' : 'sales at a modular home factory'}”. This is the help already available inside your community.`,
    target: `${at('guide-person-gives')} ${at('guide-entry-text')}`, section: at('guide-person-gives'),
    highlight: { target: `${at('guide-person-gives')} ${at('guide-entry-text')}`, phrase: coliving ? 'ten clear slides' : 'sales at a modular home factory' },
  } },
  matches: { after: 'accept', eyebrow: 'Community team · Matches tab', beat: {
    id: 'accepted', title: 'What Accept does',
    body: 'Both members are notified right away. They come back to Dream, see why they were matched, and start helping each other in a private chat.',
    target: `${pinned} ${at('guide-accepted-result')}`, section: `^${at('guide-match-row')}`,
  } },
  create: { after: 'page', eyebrow: 'Community team · New community', beat: {
    id: 'type', title: 'Pick the type that fits',
    body: 'A Dinner is a one-time event. An Accelerator cohort runs for a set program. Alumni and Residents communities stay open with no end date.',
    target: at('guide-community-type'), section: at('guide-community-type'),
  } },
});

export function tourCaptionCopy(title: string, body: string): TourCopy | undefined {
  if (title === 'Your conversations') return { eyebrow: 'Resident · Messages page', title, body, captionPhrase: 'private thread' };
  const addition = Object.values(teamAdditions(false)).find(item => item.beat.title === title);
  if (addition) return { eyebrow: addition.eyebrow, title, body };
  const copy = Object.values(TOUR_COPY_REVISIONS).find(value => value.title === title);
  return copy && title === 'How to read the chart' && body === COLIVING_CHART_COPY
    ? { ...copy, body, captionPhrase: '8 asking, 1 offering' } : copy;
}

export function walkthroughFor(role: DemoRole, c: GuideContext, coliving: boolean): Walkthrough {
  const original = originalWalkthrough(role, c, coliving);
  const additions = role === 'organizer' ? teamAdditions(coliving) : {};
  return {
    ...original,
    steps: original.steps.map(step => ({
      ...step,
      ...(step.kind === 'closing' ? {
        title: 'Try it with your community.',
        body: 'Start a free pilot with one community, cohort, or event. Most are ready in about a week.',
      } : {}),
      beats: step.beats.flatMap(beat => {
        const copy = TOUR_COPY_REVISIONS[beat.title];
        const revised = copy ? { ...beat, title: copy.title, body: coliving && beat.title === 'Where help is thin' ? COLIVING_CHART_COPY : copy.body } : beat;
        const addition = additions[step.id];
        return addition?.after === beat.id ? [revised, addition.beat] : [revised];
      }),
    })),
  };
}

/** Concise Show me sentences (max 16 words); titles in coliving-guide-data.ts already fit 5 words. */
const SHOW_ME: Record<'team' | 'resident', Record<string, string>> = {
  team: {
    join: 'Residents open this link to share their hopes and offers.',
    decide: 'Your team reviews suggestions, and both residents still choose whether to meet.',
    attention: 'These residents may need a friendly welcome or a nudge about an introduction.',
    share: 'The impact report shows participation and reported help, never private conversations.',
    'new-house': 'A new house gets its own details and join link.',
    people: 'Profiles show who joined and what each resident hopes for or offers.',
    offers: 'Skills, time and local knowledge already available in your community.',
    contributors: 'These contributors, including house ambassadors, help new neighbours settle in.',
    helped: 'Reported help records residents saying a Dream moved forward.',
  },
  resident: {
    wants: 'Guided questions help you name the experiences and people you want.',
    why: 'Each introduction pairs something you want with something another person offered.',
    yes: 'Contact details and a conversation open only after both people agree.',
    change: 'Your profile can grow as you settle in.',
    offers: 'Practical skills, local tips and a little time can help a neighbour.',
    chat: 'Your thread keeps the introduction and messages together after you both say yes.',
    houses: 'Maya’s introductions include another house and an alumnus, beyond her front door.',
    privacy: 'You decide which introductions to accept and what your profile shares.',
    goal: 'Your main goal keeps your Dreams aligned with this stage of life.',
    'profile-gives': 'Your Gives can change as you learn or find more time.',
  },
};

export type QuestionWalk = { id: string; question: string; related: [string, string]; step: WalkStep };
export function walkQuestions(role: DemoRole, c: GuideContext, coliving: boolean): QuestionWalk[] {
  if (!coliving) {
    const steps = originalWalkthrough(role, c, false).steps.filter((s) => !s.kind || s.kind === 'beats');
    return steps.map((s, i) => {
      const b = s.beats[s.beats.length - 1];
      return {
        id: s.id, question: `Show me: ${b.title.toLowerCase()}`,
        related: [steps[(i + 1) % steps.length].id, steps[(i + steps.length - 1) % steps.length].id] as [string, string],
        // Answers keep the presentation but never press controls; they start from seed at their page.
        step: { ...s, id: `q-${s.id}`, via: undefined, route: s.beats[s.beats.length - 1].route ?? s.route, beats: [{
          ...b, press: undefined, via: undefined, route: undefined, action: b.action === 'type' ? 'point' : b.action,
          ...(s.id === 'week' ? { body: 'No match yet or Waiting on a reply: find a match or send a reminder.' } : {}),
        }] },
      };
    });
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
  return colivingGuideQuestions(role, c).map((q) => {
    const needs = q.id === 'needs';
    const privacy = q.id === 'chat' ? 'Private. Only you and Amara can read this.' : undefined;
    const body = privacy ?? (q.id === 'attention' ? 'No match yet or Waiting on a reply: find a match or send a reminder.' : needs ? CAREER_GAP : (SHOW_ME[role === 'organizer' ? 'team' : 'resident'][q.id] ?? q.sentence));
    const target = q.id === 'attention' ? at('week-attention') : q.id === 'contributors' ? at('week-helpers') : privacy ? at('messages-thread') : needs ? chartRow('Career introductions') : q.target;
    return {
      id: q.id, question: q.question, related: q.related,
      step: { id: `q-${q.id}`, chapter: 0, route: privacy ? '/messages/*' : q.route, ...(privacy ? { go: '/messages' } : {}), fits: contexts[q.id] ?? 'Sharing hopes and offers gives people a reason to connect.', beats: [{
        id: 'answer', title: q.title, body, target, section: needs ? at('guide-supply-demand') : target,
        highlight: privacy ? { target: at('messages-privacy'), phrase: privacy } : q.id === 'attention' ? { target: WEEK_STATUS, pick: '(No match yet|Waiting on a reply)' } : needs ? chartHighlight(target, 'the career numbers') : undefined,
      }] },
    };
  });
}
