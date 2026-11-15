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
  /** Typed mode only: which of the attendee's three dreams (0-2) this item came from. */
  dreamIndex?: number;
}

/** A locally inferred (or manually added) contribution awaiting attendee approval. */
export interface DraftGive {
  id: string;
  text: string;
  /** Short excerpt from the attendee's own background text that this suggestion is grounded in. Empty for manual entries. */
  evidence: string;
  selected: boolean;
  source: ItemSource;
}

export interface ContributionStats {
  chars: number;
  lines: number;
  roleLines: number;
  experienceLines: number;
  skillLines: number;
}

export interface ExtractionState {
  fileId: string;
  status: 'ok' | 'empty' | 'unsupported' | 'error';
  message: string;
  chars: number;
}

export interface StructureBullet {
  id: string;
  text: string;
}

export interface StructureSection {
  id: string;
  title: string;
  items: StructureBullet[];
}

export interface StructureDraft {
  /** sourceKeyOf(sourceText) the sections were built from (or re-confirmed against). */
  sourceKey: string;
  sections: StructureSection[];
  approved: boolean;
  /** True once the attendee changed anything, so a source change never silently replaces their edits. */
  edited: boolean;
  /** Set when the sections were rebuilt automatically after the pasted text changed. */
  rebuilt?: boolean;
}

export interface LegacyTyped {
  label: string;
  text: string;
}

export type Step =
  | 'mode' | 'typed' | 'followups' | 'coach-1' | 'coach-2' | 'coach-3' | 'coach-4'
  | 'drafting' | 'review' | 'background' | 'structure' | 'links' | 'contributions' | 'how' | 'account';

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
  /** Schema 2: typed holds three distinct dreams. Older drafts used typed[1]/[2] as obstacle/win. */
  schema?: 2;
  typed: [string, string, string];
  /** Obstacle/win text from pre-schema-2 drafts, kept so nothing is silently lost. */
  legacyTyped?: LegacyTyped[];
  /** followups.dreams[i] is the dream index (0-2) question i refines. */
  followups: { questions: string[]; answers: string[]; skipped: boolean[]; index: number; sourceKey: string; dreams: number[] };
  coaching: CoachAnswers;
  /**
   * selectionPolicy 2: suggestions start unchecked and the attendee picks 3 to 5.
   * policyNotice: set once when an older auto-selected draft was cleared by migration.
   */
  review: { northStar: string; dreams: DraftDream[]; regenerations: number; sourceKey: string; fallback: boolean; selectionPolicy?: 2; policyNotice?: boolean } | null;
  linkedin: string;
  resume: StoredFile | null;
  /** Pasted LinkedIn profile text or resume text (or text extracted from the file). Stays in this browser. */
  sourceText?: string;
  extraction?: ExtractionState | null;
  /** Locally organized, attendee-edited overview of sourceText. Private; never copied to the profile. */
  structure?: StructureDraft | null;
  contributions?: { sourceKey: string; items: DraftGive[]; /** Legacy field from older drafts. Ignored: 3 gives are now required. */ confirmedNone?: boolean; replaced: boolean; stats: ContributionStats } | null;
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
  raw: { mode: OnboardMode; typed?: [string, string, string]; followups?: { q: string; a: string; dream?: number }[]; coaching?: CoachAnswers };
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
  /** Self-reported outcomes logged by the attendee. Optional so older saved memberships load unchanged. */
  outcomes?: Outcome[];
}

export type OutcomeKind = 'dream-achieved' | 'helped-other';

/** An explicit, self-reported result the attendee confirmed on an accepted match. Local preview only. */
export interface Outcome {
  kind: OutcomeKind;
  personId: string;
  /** dream-achieved: the attendee's own dream text. helped-other: the other person's dream text. */
  dreamText: string;
  at: string;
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
