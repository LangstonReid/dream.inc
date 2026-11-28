import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { liveEnabled, supabase } from './live/client';
import { demoMode, demoPackId } from './runtime-mode';
import { demoAttendee } from './demo-seed';
import { loadCapture, saveCapture, fetchInvite, type CaptureData } from './live/data';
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
  capture?: CaptureData;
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
  demoConsents?: Record<string, boolean>;
  demoRemovedMembers?: Record<string, string[]>;
  demoInvitedPeople?: import('@/data/types').Person[];
  demoInvitationSentAt?: Record<string, string>;
}

const KEY = demoMode ? (demoPackId==='default'?'dream-showcase-state-v1':`dream-showcase-state-${demoPackId}-v3`) : 'dream-demo-state-v1';

function initialState(): StoreState {
  const p = people[0];
  const demoAccount=demoMode?demoAttendee():null;
  return {
    analytics: emptyAnalytics(),
    dreamCheckins: {},
    role: 'attendee',
    me: {
      name: liveEnabled ? '' : p.name,
      bio: liveEnabled ? '' : p.bio,
      trying: liveEnabled ? '' : p.trying,
      help: liveEnabled ? '' : p.help,
      giveCategory: p.giveCategory,
      giveText: liveEnabled ? '' : p.give,
      phone: '',
      notify: { text: !liveEnabled, email: !liveEnabled, digest: false },
      onboarded: !liveEnabled,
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
    attendee: demoAccount?{accounts:{[demoAccount.id]:demoAccount},sessionId:demoAccount.id}:emptyAttendee(),
    ...(liveEnabled ? { capture: { userId: null, ownedEventIds: [], people: [] } } : {}),
  };
}

function load(): StoreState {
  if (liveEnabled) return initialState();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return initialState();
    const loaded: StoreState = { ...initialState(), ...JSON.parse(raw) };
    if (demoPackId === 'coliving') {
      for (const account of Object.values(loaded.attendee.accounts)) for (const membership of account.memberships) {
        if (membership.profile.northStar === 'Feel at home in this city and help my neighbors feel at home too.') {
          membership.profile.northStar = 'Feel at home in this city and help my neighbours feel at home too.';
        }
      }
    }
    return loaded;
  } catch {
    return initialState();
  }
}

/** Write synchronously so callers can confirm persistence before acting on it. */
export function saveState(s: StoreState): boolean {
  if (liveEnabled) return false; // Live callers must await commit(), not claim a local save.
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
  commit: (fn: (s: StoreState) => StoreState) => Promise<void>;
  ready: boolean;
  sync: 'saved' | 'saving' | 'error';
  error: string | null;
  retry: () => Promise<void>;
  refresh: () => Promise<StoreState | undefined>;
  loadInvite: (key: string) => Promise<void>;
}

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StoreState>(load);
  const ref = useRef(state);
  const persisted = useRef(state);
  const generation = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const publicInvites = useRef<StoreState['createdEvents']>([]);
  const [ready, setReady] = useState(!liveEnabled);
  const [sync, setSync] = useState<'saved' | 'saving' | 'error'>('saved');
  const [error, setError] = useState<string | null>(null);
  const dirty = useRef(false);
  const replace = useCallback((next: StoreState) => { ref.current = next; setState(next); }, []);
  const refresh = useCallback(async () => {
    if (!supabase || dirty.current) return;
    const version = generation.current;
    const auth = await supabase.auth.getUser();
    if (auth.error && auth.error.name !== 'AuthSessionMissingError') throw new Error('Could not verify your session. Check your connection and retry.');
    const user = auth.data.user;
    const next = await loadCapture(user, initialState());
    if (dirty.current || version !== generation.current) return;
    // Public invite details may be needed before membership has been saved.
    next.createdEvents = [...next.createdEvents, ...publicInvites.current.filter(e => !next.createdEvents.some(n => n.id === e.id))];
    persisted.current = next;
    replace(next);
    return next;
  }, [replace]);
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let alive = true;
    const hydrate = async () => {
      if (dirty.current) return;
      try { await refresh(); if (alive) setError(null); }
      catch (e) { if (alive) setError(e instanceof Error ? e.message : 'Could not load your data.'); }
      finally { if (alive) setReady(true); }
    };
    void hydrate();
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (event !== 'SIGNED_IN' && event !== 'PASSWORD_RECOVERY' && event !== 'SIGNED_OUT' && event !== 'USER_UPDATED') return;
      if ((event === 'SIGNED_IN'||event==='PASSWORD_RECOVERY') && ref.current.capture?.userId === session?.user.id) return;
      if (event === 'USER_UPDATED' && ref.current.capture?.userId === session?.user.id) return;
      generation.current++;
      dirty.current = false;
      setSync('saved');
      setError(null);
      persisted.current = initialState();
      replace(initialState());
      setReady(false);
      queueMicrotask(() => { void hydrate(); });
    });
    const focus = () => { void hydrate(); };
    const poll = window.setInterval(focus, 30000);
    window.addEventListener('focus', focus);
    return () => { alive = false; subscription.unsubscribe(); clearInterval(poll); window.removeEventListener('focus', focus); };
  }, [refresh, replace]);
  useEffect(() => {
    if (liveEnabled) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage full, keep in memory */
    }
  }, [state]);
  const enqueue = useCallback((): Promise<void> => {
    if (!liveEnabled) return Promise.resolve();
    if (!ref.current.capture?.userId) {
      if (ref.current.attendee.sessionId) return Promise.reject(new Error('Sign in before saving your profile.'));
      return Promise.resolve(); // Public invite selection is browser-only state.
    }
    dirty.current = true;
    setSync('saving'); setError(null);
    const version = generation.current;
    const work = queue.current.catch(() => undefined).then(async () => {
      if (version !== generation.current) throw new Error('Your sign-in changed before saving. Your answers have not been cleared.');
      const snapshot = ref.current;
      await saveCapture(persisted.current, snapshot, snapshot.capture!.userId!);
      if (version !== generation.current) throw new Error('Your sign-in changed while saving. Sign in again to check your saved profile; your answers have not been cleared.');
      persisted.current = snapshot;
      if (ref.current === snapshot) { dirty.current = false; setSync('saved'); }
    }).catch((e) => {
      if (version === generation.current) { setSync('error'); setError(e instanceof Error ? e.message : 'Your changes could not be saved.'); }
      throw e;
    });
    queue.current = work;
    return work;
  }, []);
  const commit = useCallback(async (fn: (s: StoreState) => StoreState) => {
    replace(fn(ref.current));
    await enqueue();
  }, [replace, enqueue]);
  const update = useCallback((fn: (s: StoreState) => StoreState) => { void commit(fn).catch(() => undefined); }, [commit]);
  const reset = useCallback(() => { if (!liveEnabled) replace(initialState()); }, [replace]);
  const loadInvite = useCallback(async (key: string) => {
    if (!liveEnabled) return;
    const ev = await fetchInvite(key);
    if (ev) {
      publicInvites.current = [...publicInvites.current.filter(e => e.id !== ev.id), ev];
      const add = (s: StoreState) => ({ ...s, createdEvents: [...s.createdEvents.filter(e => e.id !== ev.id), ev] });
      persisted.current = add(persisted.current); replace(add(ref.current));
    }
  }, [replace]);
  useEffect(() => {
    if (!liveEnabled) return;
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  const retry = useCallback(async () => {
    if (!ready || !ref.current.capture?.userId) {
      try { await refresh(); setError(null); setReady(true); setSync('saved'); }
      catch (e) { setError(e instanceof Error ? e.message : 'Could not load your data.'); throw e; }
    } else await enqueue();
  }, [ready, refresh, enqueue]);
  const value = useMemo(() => ({ state, update, reset, commit, ready, sync, error, retry, refresh, loadInvite }), [state, update, reset, commit, ready, sync, error, retry, refresh, loadInvite]);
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
