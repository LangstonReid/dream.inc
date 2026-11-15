// Frontend-only attendee model. Everything here lives in this browser.

export type OnboardMode = 'typed' | 'coaching';
export type ItemSource = 'ai_draft' | 'user_edited' | 'user_added';
export type GivesStatus = 'pending' | 'ready';

/** Internal tag only. Never shown as a picker to attendees. */
export type Topic =
  | 'customers' | 'funding' | 'hiring' | 'career' | 'mentorship' | 'press' | 'partnerships'
  | 'product' | 'skills' | 'network' | 'retail' | 'distribution' | 'manufacturing' | 'community'
  | 'pricing' | 'real-estate' | 'general';

export interface Item {
  id: string;
  text: string;
  category: Topic;
  source: ItemSource;
}

export interface DraftDream extends Item {
  selected: boolean;
}

export type Step =
  | 'mode' | 'typed' | 'followups' | 'coach-1' | 'coach-2' | 'coach-3' | 'coach-4'
  | 'drafting' | 'review' | 'background' | 'links' | 'how' | 'account';

export interface StoredFile {
  fileId: string;
  name: string;
  size: number;
  type: string;
}

export interface Links {
  instagram: string;
  website: string;
  youtube: string;
}

export interface CoachAnswers {
  situation: string[];
  hardest: string[];
  progress: string[];
  people: string[];
  other: string;
}

export interface Draft {
  v: 1;
  id: string;
  eventId: string;
  step: Step;
  history: Step[];
  startedAt: string;
  updatedAt: string;
  expiresAt: string;
  mode: OnboardMode | null;
  typed: [string, string, string];
  followups: { questions: string[]; answers: string[]; skipped: boolean[]; index: number; sourceKey: string };
  coaching: CoachAnswers;
  review: { northStar: string; dreams: DraftDream[]; regenerations: number; sourceKey: string; fallback: boolean } | null;
  linkedin: string;
  resume: StoredFile | null;
  links: Links;
  account: { firstName: string; lastName: string; email: string; method: 'email' | 'google-preview' };
}

export type LinkKey = 'linkedin' | 'instagram' | 'website' | 'youtube';

export interface AttendeeProfile {
  northStar: string;
  dreams: Item[];
  gives: Item[];
  givesStatus: GivesStatus;
  givesBannerSeen: boolean;
  linkedin: string;
  resume: StoredFile | null;
  links: Links;
  visibility: Record<LinkKey, boolean>;
  raw: { mode: OnboardMode; typed?: [string, string, string]; followups?: { q: string; a: string }[]; coaching?: CoachAnswers };
  updatedAt: string;
}

export interface Membership {
  eventId: string;
  completedAt: string;
  mode: OnboardMode;
  profile: AttendeeProfile;
  dismissed: string[];
  dismissedTopics: Topic[];
  accepted: Record<string, string>;
}

export interface LocalAccount {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  method: 'email' | 'google-preview';
  googleConnected: boolean;
  createdAt: string;
  notify: { newMatch: boolean; newMessage: boolean };
  memberships: Membership[];
  activeEventId: string;
  threadIds: string[];
}

export interface AttendeeState {
  accounts: Record<string, LocalAccount>;
  sessionId: string | null;
}

export const emptyAttendee = (): AttendeeState => ({ accounts: {}, sessionId: null });
