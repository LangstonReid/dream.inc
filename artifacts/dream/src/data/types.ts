export type GiveCategory = 'Intros' | 'Advice' | 'Skills' | 'Space' | 'Capital' | 'Time';
export const GIVE_CATEGORIES: GiveCategory[] = ['Intros', 'Advice', 'Skills', 'Space', 'Capital', 'Time'];

export type PersonStatus = 'invited' | 'onboarding' | 'network';

export interface Person {
  email?: string;
  dreamEntries?: string[];
  giveEntries?: string[];
  id: string;
  name: string;
  bio: string;
  trying: string;
  help: string;
  dream: string;
  dreamShort: string;
  theme: string;
  give: string;
  giveShort: string;
  giveCategory: GiveCategory;
  eventIds: string[];
  status: PersonStatus;
  joinedAt: string;
}

export type EventKind = 'Dinner' | 'Accelerator cohort' | 'Alumni community' | 'Residents community';

export interface DreamEvent {
  id: string;
  token: string;
  name: string;
  kind: EventKind;
  host: string;
  hostLine: string;
  logoText: string;
  logoImage?: string;
  iconImage?: string;
  eventLogoPath?: string;
  accent: string;
  brandAccentColor?: string;
  brandTheme?: 'light' | 'dark';
  labelDreams?: string;
  labelGives?: string;
  dateLabel: string;
  eventDate?: string | null;
  dateOverride?: string | null;
  location: string;
  strictness: 50 | 60 | 75;
  attendeeLabel: string;
  giveCategories: GiveCategory[];
  active: boolean;
  archivedAt?: string;
  registrationClosed?: boolean;
  dreamExamples: { trying: string; help: string }[];
  createdAt: string;
  startsAt?: string;
  /** Organizer overrides for the attendee welcome and gives copy. */
  welcomeHeadline?: string;
  welcomeBullets?: string[];
  givesIntro?: string;
}

export type MatchStatus = 'pending' | 'accepted' | 'skipped' | 'archived';

export interface Match {
  id: string;
  eventId: string;
  aId: string;
  bId: string;
  score: number;
  reason: string;
  status: MatchStatus;
  createdAt: string;
  filled: boolean;
}

export interface Message {
  id: string;
  from: 'me' | 'them';
  text: string;
  at: string;
}

export interface Thread {
  id: string;
  matchId: string;
  personId: string;
  unread: boolean;
  messages: Message[];
}

export interface ManualMatch {
  id: string;
  aId: string;
  bId: string;
  intro: string;
  sentAt: string;
  by: string;
}

export type PlanId = 'event' | 'community';
