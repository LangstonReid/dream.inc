import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { people } from '@/data/people';
import { emptyAttendee, type AttendeeState } from './attendee/types';
import { emptyAnalytics, type AnalyticsPreferences, type DreamCheckin } from './community-analytics';
import type { BrandFeatureInterest, BrandingVersion, EventBrandOverrides, OrganizationBrandDefaults } from './branding';
import type { DreamEvent, GiveCategory, ManualMatch, Match, MatchStatus, Message, PlanId, Thread } from '@/data/types';

export type Role = 'attendee' | 'organizer' | 'admin';

export interface MeProfile {
  name: string;
  bio: string;
  trying: string;
  help: string;
  giveCategory: GiveCategory;
  giveText: string;
  phone: string;
  notify: { text: boolean; email: boolean; digest: boolean };
  onboarded: boolean;
}

export interface StoreState {
  analytics: AnalyticsPreferences;
  dreamCheckins: Record<string, DreamCheckin>;
  role: Role;
  me: MeProfile;
  saved: string[];
  passed: string[];
  reported: string[];
  sent: Record<string, Message[]>;
  readThreads: string[];
  extraThreads: Thread[];
  matchStatus: Record<string, MatchStatus>;
  extraMatches: Match[];
  createdEvents: DreamEvent[];
  eventPatches: Record<string, Partial<DreamEvent>>;
  organizationBrandDefaults: OrganizationBrandDefaults;
  eventBrandingEnabled: Record<string, boolean>;
  eventBrandOverrides: Record<string, EventBrandOverrides>;
  brandHistory: Record<string, BrandingVersion[]>;
  brandFeatureInterests: BrandFeatureInterest[];
  runsUsed: Record<string, number>;
  plan: PlanId;
  planChangedAt: string | null;
  manual: ManualMatch[];
  inviteEventId: string | null;
  joinedEvents: string[];
  attendee: AttendeeState;
}

const KEY = 'dream-demo-state-v1';

function initialState(): StoreState {
  const p = people[0];
  return {
    analytics: emptyAnalytics(),
    dreamCheckins: {},
    role: 'attendee',
    me: {
      name: p.name,
      bio: p.bio,
      trying: p.trying,
      help: p.help,
      giveCategory: p.giveCategory,
      giveText: p.give,
      phone: '',
      notify: { text: true, email: true, digest: false },
      onboarded: true,
    },
    saved: [],
    passed: [],
    reported: [],
    sent: {},
    readThreads: [],
    extraThreads: [],
    matchStatus: {},
    extraMatches: [],
    createdEvents: [],
    eventPatches: {},
    organizationBrandDefaults: {},
    eventBrandingEnabled: {},
    eventBrandOverrides: {},
    brandHistory: {},
    brandFeatureInterests: [],
    runsUsed: {},
    plan: 'community',
    planChangedAt: null,
    manual: [],
    inviteEventId: null,
    joinedEvents: [],
    attendee: emptyAttendee(),
  };
}

function load(): StoreState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return initialState();
    return { ...initialState(), ...JSON.parse(raw) };
  } catch {
    return initialState();
  }
}

/** Write synchronously so callers can confirm persistence before acting on it. */
export function saveState(s: StoreState): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') !== null;
  } catch {
    return false;
  }
}

interface Ctx {
  state: StoreState;
  update: (fn: (s: StoreState) => StoreState) => void;
  reset: () => void;
}

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StoreState>(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage full, keep in memory */
    }
  }, [state]);
  const update = useCallback((fn: (s: StoreState) => StoreState) => setState(fn), []);
  const reset = useCallback(() => setState(initialState()), []);
  const value = useMemo(() => ({ state, update, reset }), [state, update, reset]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): Ctx {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('useStore must be used inside StoreProvider');
  return c;
}

export function toggleIn(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}
