import type { DemoRole } from './demo-config';
import { ROLE_INFO } from './demo-config';
import { colivingGuideQuestions, type GuideContext } from './coliving-guide-data';

/**
 * Shared walkthrough model for both demo packs.
 * A tour has six content stops plus the centred story and closing cards. Each stop has two beats:
 * the page (its real title) and the value. Only the value beat carries a highlight.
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
const navTo = (n: string): Via => ({ target: at(`nav-${n}`) });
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
const CAREER_GAP = 'Career introductions show {mark}, so the team can invite a few more career mentors.';
const waitingRow = `${at('guide-match-row')}:has(${at('waiting-suggestion-accept')})`;
const pinned = `${at('guide-match-row')}[data-guide-match-id="{row}"]`;
const REVIEW_TITLE = 'main h1, h1, #pick-title';
const GIVES_TITLE = 'main h1, h1, [data-testid="panel-gives-minimum"] p';
/** First sentence fragment of a resident's first Dream, as written. */
const FIRST_DREAM = '^\\s*((?:[^\\s.!?,]+\\s+){1,7}[^\\s.!?,]+)';
/** The reason after "For:" on a suggested match row, up to its first full stop or comma. */
const ROW_REASON = 'For:\\s*((?:[^\\s.!?,]+\\s+){1,7}[^\\s.!?,]+)';
const WEEK_TITLE = '[data-testid="section-actions"] > div:first-child h2';
const ATTENTION_CAPTION = `${at('guide-attention')} .caption`;

/* ---------- Coliving pack: Linden Houses ---------- */

function residentTour(c: GuideContext): Walkthrough {
  const e = c.eventId ?? 'e1';
  const thread = c.threadId ? `/messages/${c.threadId}` : '/messages';
  const steps: WalkStep[] = [
    { id: 'invite', chapter: 0, screen: 'res-invite', route: `/i/${c.token ?? 'willow-house'}?welcome=1`, fits: 'Everything starts here, when residents join their community.', beats: [
      { id: 'page', title: 'An invitation to belong', body: 'Maya opens her Willow House link and lands on this invitation before she shares anything.', target: at('guide-invite') },
      { id: 'value', title: 'Small, specific asks', body: 'The invitation asks for three hopes and three small ways you could help a neighbour, nothing more.', target: 'main ul > li:nth-child(2)',
        highlight: { phrase: 'three small ways you could help a neighbour', target: 'main ul > li:nth-child(2)' } },
    ] },
    { id: 'share', chapter: 1, screen: 'res-review', route: `/onboard?e=${e}&tour=review`, via: { target: at('guide-go-review') }, fits: 'Specific hopes and offers give neighbours a clear reason to connect.', beats: [
      { id: 'dreams', title: 'Her three Dreams', body: 'Her answers become three Dreams she can keep, edit or replace before anyone sees them.', target: REVIEW_TITLE, section: at('guide-review-dreams') },
      { id: 'gives', title: 'And three things she can give', body: 'Her Gives are just as concrete, like Mandarin is my first language, so neighbours know what to ask.',
        route: `/onboard?e=${e}&tour=gives`, via: { target: at('guide-go-gives') }, target: GIVES_TITLE, section: at('guide-gives'),
        highlight: { phrase: 'Mandarin is my first language', target: at('guide-gives') } },
    ] },
    { id: 'matches', chapter: 2, screen: 'res-matches', route: '/matches*', go: '/matches/cg-e1-maya-portfolio', via: { target: at('guide-go-matches') }, fits: 'Dream turns residents’ hopes and offers into useful introductions.', beats: [
      { id: 'page', title: 'All her matches', body: 'Every introduction here explains, in plain words, why Maya and a neighbour might help each other.', target: TITLE },
      { id: 'yes', title: 'Owen can help, so Maya says yes', body: 'Owen will give her portfolio an honest review. Maya says yes, and they connect only because Owen agreed too.',
        target: at('guide-intro-reason'), section: at('intro-consent'),
        highlight: { phrase: 'Owen will give her portfolio an honest review', target: at('guide-intro-reason') }, press: at('guide-intro-yes') },
    ] },
    { id: 'conversation', chapter: 3, screen: 'res-messages', route: thread, via: { target: `${at('guide-intro-outcome')} a[href*="/messages/"]` }, fits: 'Introductions become real connections when people start talking.', beats: [
      { id: 'page', title: 'Your conversations', body: 'Once both say yes, Maya and Owen share a private conversation that only the two of them can read.', target: `${at('conversation')} h1` },
      { id: 'why', title: 'Why they met', body: 'The thread starts with why they met: Maya is moving into product design, so saying hello feels natural.',
        target: `${at('conversation')} details > p`, section: `${at('conversation')} details`,
        highlight: { phrase: 'Maya is moving into product design', target: `${at('conversation')} details > p` } },
    ] },
    { id: 'profile', chapter: 4, screen: 'res-profile', route: '/profile', via: navTo('my-profile'), fits: 'Current profiles help the next introduction stay useful.', beats: [
      { id: 'page', title: 'My Profile', body: 'Maya’s profile keeps her Dreams and Gives in one place, and she can edit them any time.', target: TITLE },
      { id: 'update', title: 'Offers that keep up with her', body: 'If her offers change, she uses Edit, so a Give like ten clear slides always reflects what she can do.',
        target: '[data-testid="card-give-0"]', section: 'section[aria-labelledby="h-gives"]',
        highlight: { phrase: 'ten clear slides', target: '[data-testid="card-give-0"]' } },
    ] },
    { id: 'beyond', chapter: 4, screen: 'res-matches', route: '/matches*', go: '/matches', via: navTo('matches'), fits: 'The wider network brings help from other houses and alumni.', beats: [
      { id: 'page', title: 'Beyond Willow House', body: 'Maya can meet Ruby at Cedar House and stay connected to Willow alumni, not only neighbours down the hall.', target: TITLE },
      { id: 'alumni', title: 'Alumni stay in reach', body: 'Sana, a Willow alum in Paris, hires junior designers, so moving out does not mean losing touch.',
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
      { id: 'page', title: 'Everyone who joined', body: `The People page lists every one of your ${who}, with their Dreams and Gives side by side.`, target: TITLE },
      { id: 'dreams', title: 'What they hope for', body: '“{mark}” gives the team a clear starting point for useful introductions.',
        target: at('guide-person-dreams'), section: `^tr, li, ${at('guide-people-list')}`,
        highlight: { target: at('guide-person-dreams'), pick: FIRST_DREAM, alt: 'their own words' } },
    ] },
    { id: 'matches', chapter: 1, screen: 'org-matches', route: `${room}?tab=matches`, via: tabTo('matches'), fits: 'The team chooses which introductions are worth offering.', beats: [
      { id: 'page', title: 'Suggested introductions', body: `Dream suggests introductions between ${who}, and your team decides which ones are worth sending.`, target: at('guide-match-overview'), section: at('guide-match-overview') },
      { id: 'accept', title: 'A reason worth accepting', body: `“{mark}” explains the introduction; both ${who} still choose whether to meet.`,
        target: `${waitingRow} ${at('guide-match-reason')}`, section: `^${at('guide-match-row')}`, pinRow: true,
        highlight: { target: `${pinned} ${at('guide-match-reason')}`, pick: ROW_REASON, alt: 'a clear reason' }, press: `${pinned} ${at('waiting-suggestion-accept')}` },
    ] },
    { id: 'analytics', chapter: 2, screen: coliving ? 'org-insights' : 'org-analytics', route: `${room}?tab=analytics`, via: tabTo('analytics'), fits: 'This is how the team decides what to organise next.', beats: [
      { id: 'page', title: 'Wants beside offers', body: `This chart sets what ${who} want beside what others offer, so gaps stand out.`, target: '[data-testid="card-q2"] h2', section: '[data-testid="card-q2"]' },
      { id: 'gap', title: 'Where help is thin', body: coliving ? CAREER_GAP : 'The top row shows {mark}, a clear signal for what to organise next.',
        target: careerRow, section: at('guide-supply-demand'), highlight: chartHighlight(careerRow, 'its wanted and offered counts') },
    ] },
    { id: 'week', chapter: 2, screen: coliving ? 'org-insights' : 'org-analytics', route: `${room}?tab=analytics`, fits: `A little support helps more ${who} take part in the community.`, beats: [
      { id: 'page', title: 'A short list for this week', body: coliving ? 'This week shows who needs a hello and which house ambassadors help most.' : 'This week shows who needs a hello and which community members help most.', target: WEEK_TITLE, fallback: `${at('guide-attention')} h3` },
      { id: 'attention', title: 'Who needs attention', body: 'A hello helps people who feel stuck; these are drafts you can copy or send yourself.',
        target: ATTENTION_CAPTION, section: at('guide-attention'), highlight: { phrase: 'drafts you can copy or send yourself', target: ATTENTION_CAPTION } },
    ] },
    { id: 'impact', chapter: 3, screen: 'org-impact', route: '/org/analytics', via: navTo('analytics'), fits: 'Shared results help the team support the community together.', beats: [
      { id: 'page', title: 'Did people find real help?', body: `The impact page compares every ${coliving ? 'house' : 'event'} and shows whether ${who} found the help they asked for.`, target: TITLE },
      { id: 'share', title: 'Share the results', body: 'Download impact report gives your team a clear summary, with a share link beside it.',
        target: '[data-testid="button-download-report"]', section: `^${at('impact-export')}`,
        highlight: { phrase: 'Download impact report', target: '[data-testid="button-download-report"]' } },
    ] },
    { id: 'create', chapter: 4, screen: 'org-new', route: '/org/events/new', via: navTo(coliving ? 'new-community' : 'new-event'), fits: `Each new ${coliving ? 'house' : 'community'} brings more ${who} into the network.`, beats: [
      { id: 'page', title: 'Set the table', body: `A new ${coliving ? 'house' : 'event'} starts here, with its own invitation and join link.`, target: TITLE },
      { id: 'save', title: 'Ready when you are', body: `Save and get link gives each ${coliving ? 'house' : 'community'} one invitation, making it easy for newcomers to join.`,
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
      { id: 'page', title: 'An invitation, not a sign up form', body: `This is the page ${first} opens from her invitation, before she shares anything.`, target: at('guide-invite') },
      { id: 'value', title: 'Why it is worth joining', body: 'The invitation promises matches with people who can actually help, and introductions to people she can help.',
        target: 'main ul > li:first-child', highlight: { phrase: 'people who can actually help', target: 'main ul > li:first-child' } },
    ] },
    { id: 'share', chapter: 1, screen: 'res-review', route: `/onboard?e=${e}&tour=review`, via: { target: at('guide-go-review') }, fits: 'Sharing hopes and offers gives people a reason to connect.', beats: [
      { id: 'dreams', title: 'Her three Dreams', body: 'Her answers become three Dreams she can keep, edit or replace before anyone sees them.', target: REVIEW_TITLE, section: at('guide-review-dreams') },
      { id: 'gives', title: 'And what she can give', body: 'Her Gives are concrete offers, like review pitch decks, so others know exactly what to ask her for.',
        route: `/onboard?e=${e}&tour=gives`, via: { target: at('guide-go-gives') }, target: GIVES_TITLE, section: at('guide-gives'),
        highlight: { phrase: 'Review pitch decks', target: at('guide-gives') } },
    ] },
    { id: 'matches', chapter: 2, screen: 'res-matches', route: '/matches*', go: '/matches', via: { target: at('guide-go-matches') }, fits: 'Dream turns those hopes and offers into useful introductions.', beats: [
      { id: 'page', title: 'All her matches', body: `${first}’s matches gather people whose offers fit her Dreams, and people she could help in return.`, target: '[data-testid="text-matches-title"]', fallback: '[data-testid="detail-match"] h2' },
      { id: 'accept', title: 'She says yes', body: '“{mark}” explains the introduction; both people still choose whether to meet.',
        route: '/matches/*', go: `/matches/${c.personId ?? 'p001'}?event=${e}`, via: { target: `${at('guide-match-card')}[data-guide-waiting="true"]` },
        target: '[data-testid="text-explanation"]',
        highlight: { target: '[data-testid="text-explanation"]', pick: FIRST_DREAM, alt: 'A clear reason' }, press: '[data-testid="button-accept-match"]', pressNavigates: true },
    ] },
    { id: 'conversation', chapter: 3, screen: 'res-messages', route: '/messages/*', go: `/messages/${c.threadId ?? 't1'}`, via: navTo('messages'), fits: 'Introductions become real connections when people start talking.', beats: [
      { id: 'page', title: 'Her introductions', body: 'Every introduction both people accepted becomes a private conversation on this page.', target: at('guide-native-thread-name') },
      { id: 'thread', title: 'One private thread each', body: 'A conversation with {mark} keeps their introduction and every message together, visible only to the two of them.',
        target: at('guide-native-thread-name'), highlight: { target: at('guide-native-thread-name'), pick: '(.+)', alt: 'each match' } },
    ] },
    { id: 'profile', chapter: 4, screen: 'res-profile', route: '/profile', via: navTo('my-profile'), fits: 'Current profiles help the next introduction stay useful.', beats: [
      { id: 'page', title: 'My Profile', body: `${first} keeps her Dreams and Gives here, and can change them as life changes.`, target: TITLE },
      { id: 'dreams', title: 'Dreams can change', body: 'When a Dream like raise a seed round changes, she uses Edit so new matches stay useful.',
        target: '[data-testid="card-dream-1"]', highlight: { phrase: 'raise a seed round', target: '[data-testid="card-dream-1"]' } },
    ] },
    { id: 'beyond', chapter: 4, screen: 'res-matches', route: '/matches*', go: '/matches', via: navTo('matches'), fits: 'Every community she joins widens who can help.', beats: [
      { id: 'page', title: 'Every community she joined', body: 'Her matches come from every community she has joined, not only the one in this invitation.', target: '[data-testid="text-matches-title"]' },
      { id: 'other', title: 'Help from another room', body: 'Some matches arrive through {mark}, another community she joined, so help reaches beyond one room.',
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

export function walkthroughFor(role: DemoRole, c: GuideContext, coliving: boolean): Walkthrough {
  if (!coliving) return role === 'organizer' ? defaultTeam(c) : defaultResident(c);
  return role === 'organizer' ? teamTour(c) : residentTour(c);
}

export type QuestionWalk = { id: string; question: string; related: [string, string]; step: WalkStep };
export function walkQuestions(role: DemoRole, c: GuideContext, coliving: boolean): QuestionWalk[] {
  if (!coliving) {
    const steps = walkthroughFor(role, c, false).steps.filter((s) => !s.kind || s.kind === 'beats');
    return steps.map((s, i) => {
      const b = s.beats[s.beats.length - 1];
      return {
        id: s.id, question: `Show me: ${b.title.toLowerCase()}`,
        related: [steps[(i + 1) % steps.length].id, steps[(i + steps.length - 1) % steps.length].id] as [string, string],
        // Answers keep the presentation but never press controls; they start from seed at their page.
        step: { ...s, id: `q-${s.id}`, via: undefined, route: s.beats[s.beats.length - 1].route ?? s.route, beats: [{ ...b, press: undefined, via: undefined, route: undefined, action: b.action === 'type' ? 'point' : b.action }] },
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
    const body = needs ? CAREER_GAP : q.sentence;
    const target = needs ? chartRow('Career introductions') : q.target;
    return {
      id: q.id, question: q.question, related: q.related,
      step: { id: `q-${q.id}`, chapter: 0, route: q.route, fits: contexts[q.id] ?? 'Sharing hopes and offers gives people a reason to connect.', beats: [{
        id: 'answer', title: q.title, body, target, section: needs ? at('guide-supply-demand') : q.target,
        highlight: needs ? chartHighlight(target, 'the career numbers') : undefined,
      }] },
    };
  });
}
