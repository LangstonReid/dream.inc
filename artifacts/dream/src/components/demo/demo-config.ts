import { useSyncExternalStore } from 'react';
import { demoBase, demoPackId } from '@/lib/runtime-mode';
import { organization } from '@/data/content';
import { people } from '@/data/people';

export type DemoRole = 'organizer' | 'attendee';
const coliving = demoPackId === 'coliving';

export const OPERATOR = coliving ? 'Linden Houses' : 'Dream demo';
export const COLIVING = coliving;

/** Root URL of this demo pack, never a deep link or tour step. */
export function packRootUrl(): string {
  return `${window.location.origin}${demoBase.replace(/\/$/, '')}/`;
}
export async function copyText(text: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const t = document.createElement('textarea');
      t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      const ok = document.execCommand('copy');
      t.remove();
      return ok;
    } catch { return false; }
  }
}
export const ROLE_INFO: Record<DemoRole, { label: string; persona?: string; personaRole: string; value: string; first: string }> = {
  organizer: { label: 'Community team', persona: organization.owner, personaRole: 'Community manager', value: 'See whether people are actually connecting.', first: organization.owner.split(' ')[0] },
  attendee: { label: 'Resident', persona: people[0].name, personaRole: 'New resident', value: 'Turn everyday hopes and offers into introductions.', first: people[0].name.split(' ')[0] },
};

export function demoRoleFor(pathname: string): DemoRole {
  return pathname.startsWith('/org') || pathname.startsWith('/admin') ? 'organizer' : 'attendee';
}

/** Find the equivalent page for the other role, keeping the community scope. */
export function equivalentPath(pathname: string, search: string, to: DemoRole, eventId?: string): string {
  const tab = new URLSearchParams(search).get('tab');
  if (to === 'attendee') {
    if (pathname === '/org/analytics') return '/matches';
    if (tab === 'people') return '/profile';
    if (tab === 'settings') return '/settings';
    return '/matches';
  }
  if (!eventId) return '/org';
  const base = `/org/events/${eventId}`;
  if (pathname.startsWith('/profile')) return `${base}?tab=people`;
  if (pathname.startsWith('/settings')) return `${base}?tab=settings`;
  if (pathname.startsWith('/matches') || pathname.startsWith('/messages')) return `${base}?tab=matches`;
  return `${base}?tab=people`;
}

export function screenOf(pathname: string, search: string): string | null {
  const tab = new URLSearchParams(search).get('tab') ?? 'people';
  if (pathname === '/org/events/new') return 'org-new';
  if (pathname === '/org/analytics') return 'org-impact';
  if (/^\/org\/events\/[^/]+$/.test(pathname)) return `org-${tab}`;
  if (pathname === '/onboard') { const t = new URLSearchParams(search).get('tour'); return t === 'gives' ? 'res-gives' : t === 'review' ? 'res-review' : 'res-dreams'; }
  if (pathname.startsWith('/i/')) return 'res-invite';
  if (pathname.startsWith('/matches')) return 'res-matches';
  if (pathname.startsWith('/messages')) return 'res-messages';
  if (pathname.startsWith('/profile')) return 'res-profile';
  if (pathname.startsWith('/settings')) return 'res-settings';
  return null;
}

export const HELP: Record<string, string> = {
  'org-new':'Create a fictional community here, then copy its join link. It stays inside this browser and does not create a real event.',
  'org-people': 'Everyone who joined through your link, with who has written Dreams and Gives and who still needs a nudge.',
  'org-matches': 'Suggested introductions with the reason for each. Accept, adjust or skip before anyone is contacted.',
  'org-analytics': 'Signals of real connection: introductions accepted, conversations started and follow ups logged.',
  'org-settings': 'Name, look and privacy for this community. Changes here stay in this browser.',
  'org-insights': 'What residents want and what they can offer, side by side, so the community team can see gaps.',
  'res-dreams': 'The real guided questions a new resident answers. Answers stay in this browser.',
  'res-review': 'The three Dreams drawn from her answers. She can keep, edit or replace each one.',
  'res-gives': 'The real pages where a resident shares what they can offer. Nothing is sent anywhere.',
  'org-impact': 'A summary across every house or event you run, ready to share with your team.',
  'res-invite': 'This is the page a new resident sees after scanning a poster or opening a welcome message.',
  'res-matches': 'Each introduction explains why these two people might help each other. Say yes only when it feels right.',
  'res-messages': 'Once both people say yes, a private conversation opens here.',
  'res-profile': 'Dreams are specific hopes. Gives are useful offers. Both can be edited at any time.',
  'res-settings': 'Notification and privacy choices for this community.',
};

export type TourStep = { id: string; screen?: string; title: string; body: string; to?: string; target?: string[]; kind?: 'draft' | 'closing' };

export function tourSteps(role: DemoRole, ctx: { eventId?: string; token?: string; threadId?: string }): TourStep[] {
  const e = ctx.eventId ? `/org/events/${ctx.eventId}` : '/org';
  if (coliving) return colivingSteps(role, ctx, e);
  if (role === 'attendee') return [
    { id: 'invite', screen: 'res-invite', title: 'An invitation, not a sign up form', body: `${ROLE_INFO.attendee.first} opens the community link. One page explains who is here and how their Dreams and Gives can lead to useful introductions.`, to: ctx.token ? `/i/${ctx.token}?welcome=1` : '/matches', target: ['main h1', 'h1', 'main'] },
    { id: 'draft', screen: 'res-draft', title: 'Three Dreams, three Gives', body: 'Dreams are specific everyday hopes. Gives are small useful offers. Try editing these; they stay in this browser only.', kind: 'draft' },
    { id: 'matches', screen: 'res-matches', title: 'Introductions with a reason', body: 'Each match shows why these two people might help each other, in plain words drawn from what they wrote.', to: '/matches', target: ['[data-tour="resident-matches"]', '[data-testid^="card-match"]', 'main h1', 'main'] },
    { id: 'yes', screen: 'res-matches', title: 'Say yes when it feels right', body: 'Both people choose whether to meet. Try saying yes to Owen, who has already agreed to meet Maya. It changes only this fictional walkthrough.', to: '/matches', target: ['[data-tour="intro-consent"]', '[data-testid="button-accept-match"]', '[data-testid^="button-accept"]', 'main'] },
    { id: 'conversation', screen: 'res-messages', title: 'A conversation opens', body: 'Once both say yes, a private thread starts with the reason they were introduced at the top.', to: ctx.threadId ? `/messages/${ctx.threadId}` : '/messages', target: ['[data-tour="conversation"]', '[data-tour="composer"]', '[data-testid^="thread-"]', 'main'] },
    { id: 'profile', screen: 'res-profile', title: 'A profile that grows with her', body: 'Maya can update her Dreams and Gives as life in the house changes, and see the help she has given.', to: '/profile', target: ['main h1', 'main'] },
    { id: 'closing', title: 'That is the resident side', body: '', kind: 'closing' },
  ];
  return [
    { id: 'join', screen: 'org-new', title: 'One house, one join link', body: 'Try saving this fictional community. A join link appears immediately for you to copy. Nothing is created outside this browser. Next, explore the existing house together.', to: '/org/events/new', target: ['main form', '[data-testid="input-join-link"]', 'main'] },
    { id: 'people', screen: 'org-people', title: 'Who is here, at a glance', body: 'See who joined, who has written Dreams and Gives, and who might need a friendly nudge.', to: `${e}?tab=people`, target: ['[data-testid="people-summary-stats"]', 'main'] },
    { id: 'matches', screen: 'org-matches', title: 'Suggested introductions', body: 'Each suggestion explains why two residents might help each other. You stay in charge of what gets sent.', to: `${e}?tab=matches`, target: ['[data-testid^="row-match-"]', 'main'] },
    { id: 'analytics', screen: 'org-analytics', title: 'Are people actually connecting?', body: 'Accepted introductions, conversations started and follow ups, instead of sign up counts.', to: `${e}?tab=analytics`, target: ['main h2', 'main'] },
    { id: 'impact', screen: 'org-impact', title: 'Impact across every house', body: 'Compare communities side by side and share a calm summary with your team or owners.', to: '/org/analytics', target: ['main h1', 'main'] },
    { id: 'settings', screen: 'org-settings', title: 'Your community, your look', body: 'Name, branding and privacy choices live here. Nothing changes outside this browser in the demo.', to: `${e}?tab=settings`, target: ['main form', 'main h2', 'main'] },
    { id: 'closing', title: 'That is the community team side', body: '', kind: 'closing' },
  ];
}

function colivingSteps(role: DemoRole, ctx: { eventId?: string; token?: string; threadId?: string }, e: string): TourStep[] {
  const first = ROLE_INFO.attendee.first;
  const onboard = (t: string) => ctx.eventId ? `/onboard?e=${ctx.eventId}&tour=${t}` : '/profile';
  if (role === 'attendee') return [
    { id: 'invite', screen: 'res-invite', title: 'An invitation, not a sign up form', body: `${first} opens the link for this community. One page explains who lives here and how sharing what she wants and what she can offer leads to useful introductions.`, to: ctx.token ? `/i/${ctx.token}?welcome=1` : '/matches', target: ['main h1', 'h1', 'main'] },
    { id: 'dreams', screen: 'res-dreams', title: 'Her three Dreams, through guided questions', body: `Try ${first}'s real guided questions. Change a choice and use Continue on the page. After four questions, choose three Dreams. Next continues the tour. Practise here without changing her saved profile.`, to: onboard('dreams'), target: ['[data-tour="guided-questions"]', 'main h1', 'h1', 'main'] },
    { id: 'gives', screen: 'res-gives', title: 'Then three things she can offer', body: `${first}'s background and main goal are filled in. Use Continue on the page to review her background and choose three Gives, all within this fictional walkthrough.`, to: onboard('gives'), target: ['main textarea', 'main h1', 'h1', 'main'] },
    { id: 'intro', screen: 'res-matches', title: 'An introduction with a reason, and a yes', body: `Each introduction says why two residents might help each other, drawn from what they wrote. Both choose whether to meet. Owen has already offered ${first} feedback on her portfolio. Read the reason, then try saying yes. It changes only this fictional walkthrough.`, to: '/matches', target: ['[data-tour="intro-consent"]', '[data-tour="resident-matches"]', '[data-testid^="card-match"]', 'main'] },
    { id: 'conversation', screen: 'res-messages', title: 'A conversation opens', body: 'Once both say yes, a private thread starts with the reason they were introduced at the top.', to: ctx.threadId ? `/messages/${ctx.threadId}` : '/messages', target: ['[data-tour="conversation"]', '[data-tour="composer"]', '[data-testid^="thread-"]', 'main'] },
    { id: 'profile', screen: 'res-profile', title: 'A profile that grows with her', body: `${first} can update what she wants and what she offers as life in the house changes.`, to: '/profile', target: ['main h1', 'main'] },
    { id: 'closing', title: 'That is the resident side', body: '', kind: 'closing' },
  ];
  return [
    { id: 'join', screen: 'org-new', title: 'New community, one join link', body: 'Try saving a fictional community. A join link appears for you to copy. Nothing is created outside this browser.', to: '/org/events/new', target: ['main form', '[data-testid="input-join-link"]', 'main'] },
    { id: 'people', screen: 'org-people', title: 'Who lives here, at a glance', body: 'See which residents joined, who has shared what they want and offer, and who might need a friendly nudge.', to: `${e}?tab=people`, target: ['[data-testid="people-summary-stats"]', 'main'] },
    { id: 'matches', screen: 'org-matches', title: 'Suggested introductions', body: 'Each suggestion explains why two residents might help each other. The community team decides what gets sent.', to: `${e}?tab=matches`, target: ['[data-testid^="row-match-"]', 'main'] },
    { id: 'wanted', screen: 'org-insights', title: 'What residents want', body: 'The most common things residents hope for in this community. A clear signal for what to organise next.', to: `${e}?tab=analytics`, target: ['[data-tour="insight-wanted"]', '[data-testid="insight-wanted"]', '[data-testid*="wanted"]', 'main h2', 'main'] },
    { id: 'offered', screen: 'org-insights', title: 'What residents can offer', body: 'The skills and help residents put forward. Set beside what people want, it shows where neighbours can already help each other.', to: `${e}?tab=analytics`, target: ['[data-tour="insight-offered"]', '[data-testid="insight-offered"]', '[data-testid*="offered"]', 'main h2', 'main'] },
    { id: 'impact', screen: 'org-impact', title: 'Download or share the impact', body: 'Download a calm summary across every community, or share a read only link with owners. In the demo both stay in this browser.', to: '/org/analytics', target: ['[data-tour="impact-export"]', '[data-testid="button-impact-download"]', '[data-testid*="download"]', '[data-testid*="share"]', 'main h1', 'main'] },
    { id: 'settings', screen: 'org-settings', title: 'This community, your look', body: 'Name, branding and privacy choices for this community. Nothing changes outside this browser.', to: `${e}?tab=settings`, target: ['main form', 'main h2', 'main'] },
    { id: 'closing', title: 'That is the community team side', body: '', kind: 'closing' },
  ];
}

export function routeMatches(to: string, pathname: string, search: string): boolean {
  const [path, query] = to.split('?');
  // A trailing * matches any page under that path, for steps entered by clicking a real card.
  if (path.endsWith('*') ? !pathname.startsWith(path.slice(0, -1)) : path !== pathname) return false;
  const want = new URLSearchParams(query ?? '');
  const have = new URLSearchParams(search);
  for (const [k, v] of want) if (k !== 'welcome' && have.get(k) !== v) return false;
  return true;
}

export const DEFAULT_DRAFT = {
  dreams: ['Find a running buddy for early mornings', 'Practise conversational Spanish over dinner', 'Learn to fix my own bike'],
  gives: ['Help with CVs and cover letters', 'Share my sourdough starter', 'Show people the best quiet study spots'],
};

export type TourState = { welcomed: boolean; role?: DemoRole; step: number; active: boolean; seen: string[]; completedRoles?: DemoRole[]; run: number; draft?: typeof DEFAULT_DRAFT; paused?:boolean; mode?:'tour'|'question'; question?:string; guideContext?:{eventId?:string;token?:string;threadId?:string} };
const DEFAULT: TourState = { welcomed: false, step: 0, active: false, seen: [], run: 0 };
const KEY = coliving ? 'dream-demo-tour-coliving-v2' : `dream-demo-tour-${demoPackId ?? 'default'}-v1`;
const WELCOME_KEY = 'dream-demo-welcome-coliving';
export function rememberWelcome() {
  if (coliving) try { localStorage.setItem(WELCOME_KEY, '1'); } catch { /* memory/session fallback */ }
}
let memory: TourState | null = null;
const subs = new Set<() => void>();

function read(): TourState {
  if (memory) return memory;
  try {
    const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(KEY) : null;
    memory = raw ? { ...DEFAULT, ...JSON.parse(raw) } : DEFAULT;
    if (coliving) {
      // A fresh document never resumes a card over an unrelated destination.
      memory = { ...memory!, active: false, paused:!!(memory?.active||memory?.paused) };
      try { if (localStorage.getItem(WELCOME_KEY)) memory.welcomed = true; } catch { /* session fallback */ }
    }
  } catch { memory = DEFAULT; }
  return memory!;
}
export function setTour(fn: (t: TourState) => TourState) {
  const next = fn(read());
  if (next === memory) return;
  memory = next;
  if (next.welcomed) rememberWelcome();
  try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* memory fallback */ }
  subs.forEach((f) => f());
}
function subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }
export function useTour(): TourState { return useSyncExternalStore(subscribe, read, read); }

export function startTour(role: DemoRole) {
  setTour((t) => ({ ...t, welcomed: true, active: true, role, step: 0, run: t.run + 1,paused:false,mode:'tour' as const,question:undefined,guideContext:undefined,draft:undefined }));
}
export function clearPackPractice() {
  setTour(t=>({...t,seen:[],draft:undefined,active:false,paused:false,question:undefined}));
  clearPackDrafts();
}
/** Only this pack's fictional onboarding drafts, without closing or restarting its guide. */
export function clearPackDrafts() {
  try {
    const prefix=coliving?'dream-showcase-draft-coliving-v2:':'dream-showcase-draft-v1:';
    const keys=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).filter((k):k is string=>!!k&&k.startsWith(prefix));
    keys.forEach(k=>localStorage.removeItem(k));
    if(coliving)localStorage.removeItem('attendee-funnel-coliving-v1');
  } catch { /* The store and tour still reset in memory when storage is blocked. */ }
}
export function markSeen(id: string) {
  setTour((t) => (t.seen.includes(id) ? t : { ...t, seen: [...t.seen, id] }));
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (f) => { const m = window.matchMedia('(prefers-reduced-motion: reduce)'); m.addEventListener('change', f); return () => m.removeEventListener('change', f); },
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  );
}

/** Keep focus inside a container when tabbing. */
export function trapTab(e: { key: string; shiftKey: boolean; preventDefault: () => void }, root: HTMLElement | null) {
  if (e.key !== 'Tab' || !root) return;
  const items = Array.from(root.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,textarea,select,[tabindex]:not([tabindex="-1"])'));
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || !root.contains(active))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (active === last || !root.contains(active))) { e.preventDefault(); first.focus(); }
}
