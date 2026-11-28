import { events } from '@/data/events';
import { matches } from '@/data/matches';
import { composeDream, ME_ID, people, peopleById } from '@/data/people';
import { threads } from '@/data/threads';
import { MANUAL_SEED } from '@/data/content';
import type { DreamEvent, Match, Person, Thread } from '@/data/types';
import type { StoreState } from './store';
import { resolveBranding } from './branding';
import { colivingDemo } from './runtime-mode';
import { colivingStories } from '@/data/coliving';

export function getBaseEvents(s: StoreState): DreamEvent[] {
  return [...(s.capture ? [] : events), ...s.createdEvents].map((event) => ({ ...event, ...s.eventPatches[event.id] }));
}

export function getBaseEvent(s: StoreState, id: string | undefined): DreamEvent | undefined {
  return id ? getBaseEvents(s).find((event) => event.id === id) : undefined;
}

export function getEvents(s: StoreState): DreamEvent[] {
  return getBaseEvents(s).map((patched) => {
    const event = patched;
    const custom = s.eventBrandingEnabled?.[event.id] ? s.eventBrandOverrides?.[event.id] : undefined;
    const defaults = s.capture && !s.capture.ownedEventIds.includes(event.id) ? {} : s.organizationBrandDefaults;
    const brand = resolveBranding(patched, defaults, custom);
    return {
      ...patched,
      name: s.capture ? event.name : brand.eventDisplayName,
      host: s.capture ? event.host : brand.organizerDisplayName,
      logoImage: s.capture ? undefined : brand.primaryLogo ?? undefined,
      iconImage: s.capture ? undefined : brand.squareMark ?? undefined,
      accent: brand.primaryColor,
      brandAccentColor: brand.accentColor,
      brandTheme: brand.theme,
      labelDreams: brand.labelDreams,
      labelGives: brand.labelGives,
      token: s.capture ? event.token : brand.slug,
      welcomeHeadline: brand.welcomeHeadline,
      welcomeBullets: brand.valueBullets,
      givesIntro: brand.givesIntroCopy,
    };
  });
}

export function getEvent(s: StoreState, id: string | undefined): DreamEvent | undefined {
  return getEvents(s).find((e) => e.id === id);
}

export function organizerEvents(s: StoreState): DreamEvent[] {
  return getEvents(s).filter(e => !e.archivedAt && canManageEvent(s,e.id));
}

export function canManageEvent(s:StoreState,id:string){
  return !s.capture||s.capture.ownedEventIds.includes(id)||!!s.capture.managedEventIds?.includes(id);
}

export function defaultOrganizerEvent(s: StoreState): DreamEvent | undefined {
  const owned = organizerEvents(s);
  if (!s.capture) return owned[0];
  return owned.find(e => e.token === 'real-pod-pizza-dinner')
    ?? [...owned].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))[0];
}

export function getMe(s: StoreState): Person {
  if (s.capture) {
    const id = s.capture.userId ?? '';
    const account = s.attendee.accounts[id];
    const member = account?.memberships.find(m => m.eventId === account.activeEventId) ?? account?.memberships[0];
    const profile = member?.profile;
    const dream = profile?.dreams.map(d => d.text).join(' · ') ?? '';
    const give = profile?.gives.map(g => g.text).join(' · ') ?? '';
    return {
      id, name: account ? `${account.firstName} ${account.lastName}`.trim() : '',
      bio: profile?.northStar ?? '', trying: dream, help: '', dream, dreamShort: dream,
      give, giveShort: give, giveCategory: 'Skills', theme: profile?.dreams[0]?.category ?? '',
      eventIds: account?.memberships.map(m => m.eventId) ?? [],
      status: member ? 'network' : 'onboarding', joinedAt: member?.completedAt ?? '',
    };
  }
  const base = peopleById[ME_ID];
  const eventIds = Array.from(new Set([...base.eventIds, ...s.joinedEvents]));
  return {
    ...base,
    name: s.me.name || base.name,
    bio: s.me.bio,
    trying: s.me.trying,
    help: s.me.help,
    dream: composeDream(s.me.trying, s.me.help),
    give: s.me.giveText,
    giveCategory: s.me.giveCategory,
    eventIds,
  };
}

export function getPerson(s: StoreState, id: string): Person | undefined {
  if (s.capture) {
    if (id === s.capture.userId) return getMe(s);
    const candidates = s.capture.people.filter(p => p.id === id);
    const person = candidates[0];
    return person ? { ...person, eventIds: [...new Set(candidates.flatMap(p => p.eventIds))] } : undefined;
  }
  if (id === ME_ID) return getMe(s);
  return peopleById[id];
}

export function getMatches(s: StoreState): Match[] {
  if (s.capture) return [];
  return [...matches, ...s.extraMatches].map((m) => (s.matchStatus[m.id] ? { ...m, status: s.matchStatus[m.id] } : m))
    .filter(m => m.status === 'accepted' || !s.demoRemovedMembers?.[m.eventId]?.some(id => id === m.aId || id === m.bId));
}

export function otherId(m: Match, viewer: string = ME_ID): string {
  return m.aId === viewer ? m.bId : m.aId;
}

export function myMatches(s: StoreState): Match[] {
  const viewer = s.capture?.userId ?? ME_ID;
  return getMatches(s)
    .filter((m) => (m.aId === viewer || m.bId === viewer) && m.status === 'accepted')
    .filter((m) => !s.passed.includes(m.id) && !s.reported.includes(m.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function isNew(m: Match): boolean {
  return Date.now() - new Date(m.createdAt).getTime() < 72 * 3600e3;
}

export function getThreads(s: StoreState): Thread[] {
  if (s.capture) return [];
  return [...threads, ...s.extraThreads]
    .map((raw) => {
      const match = colivingDemo ? getMatches(s).find(m=>m.id===raw.matchId) : undefined;
      const incoming = match?.bId === ME_ID;
      const t = incoming ? {...raw,personId:match!.aId,messages:raw.messages.map(msg=>({...msg,from:msg.from==='me'?'them' as const:'me' as const}))} : raw;
      return ({
      ...t,
      unread: t.unread && !s.readThreads.includes(t.id),
      messages: [...t.messages, ...(s.sent[t.id] ?? [])],
    });})
    .sort((a, b) => lastAt(b).localeCompare(lastAt(a)));
}

export function demoIntroductionState(s:StoreState,m:Match){
  const story=colivingStories[m.id];
  const mine=m.aId===ME_ID?'A':'B';
  const consentA=!!(s.demoConsents?.[`${m.id}:A`]??story?.consentA);
  const consentB=!!(s.demoConsents?.[`${m.id}:B`]??story?.consentB);
  return {accepted:mine==='A'?consentA:consentB,otherAccepted:mine==='A'?consentB:consentA,
    unlocked:m.status==='accepted'&&consentA&&consentB};
}

function lastAt(t: Thread): string {
  return t.messages[t.messages.length - 1]?.at ?? '9999';
}

export function threadForMatch(s: StoreState, matchId: string): Thread | undefined {
  return getThreads(s).find((t) => t.matchId === matchId);
}

export function eventPeople(eventId: string, s?: StoreState): Person[] {
  if (s?.capture) return s.capture.people.filter(p => p.eventIds.includes(eventId));
  const list = [...people, ...(s?.demoInvitedPeople ?? [])].filter((p) => p.eventIds.includes(eventId) && !s?.demoRemovedMembers?.[eventId]?.includes(p.id));
  if (s && s.joinedEvents.includes(eventId) && !list.some((p) => p.id === ME_ID)) list.unshift(getMe(s));
  return list;
}

export function getManual(s: StoreState) {
  if (s.capture) return [];
  return [...s.manual, ...MANUAL_SEED].sort((a, b) => b.sentAt.localeCompare(a.sentAt));
}

export function firstName(name: string): string {
  return name.split(' ')[0] ?? name;
}

export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
}

export function avatarTone(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return (h % 6) + 1;
}

export function timeAgo(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const m = Math.round(diff / 60e3);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 14) return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 32);
}
