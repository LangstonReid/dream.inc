import type { StoreState } from '@/lib/store';
import { getThreads } from '@/lib/selectors';
import type { Thread } from '@/data/types';
import type { Draft, Item, LocalAccount, Membership } from './types';
import { topicOf, uid } from './text';
import { approvedGives } from './contributions';

export function currentAccount(s: StoreState): LocalAccount | null {
  const id = s.attendee?.sessionId;
  return id ? s.attendee.accounts[id] ?? null : null;
}

export function activeMembership(a: LocalAccount | null): Membership | null {
  if (!a) return null;
  return a.memberships.find((m) => m.eventId === a.activeEventId) ?? a.memberships[0] ?? null;
}

export function findByEmail(s: StoreState, email: string): LocalAccount | null {
  const e = email.trim().toLowerCase();
  return Object.values(s.attendee.accounts).find((a) => a.email.toLowerCase() === e) ?? null;
}

export function patchAccount(s: StoreState, id: string, fn: (a: LocalAccount) => LocalAccount): StoreState {
  const a = s.attendee.accounts[id];
  if (!a) return s;
  return { ...s, attendee: { ...s.attendee, accounts: { ...s.attendee.accounts, [id]: fn(a) } } };
}

export function patchMembership(s: StoreState, id: string, eventId: string, fn: (m: Membership) => Membership): StoreState {
  return patchAccount(s, id, (a) => ({ ...a, memberships: a.memberships.map((m) => (m.eventId === eventId ? fn(m) : m)) }));
}

export function accountThreads(s: StoreState, a: LocalAccount): Thread[] {
  return getThreads(s).filter((t) => a.threadIds.includes(t.id));
}

export function blankGives(): Item[] {
  return [0, 1, 2].map(() => ({ id: uid('g'), text: '', category: 'general', source: 'user_added' }));
}

export function membershipFromDraft(d: Draft): Membership {
  const now = new Date().toISOString();
  const gives: Item[] = approvedGives(d.contributions?.items).map(({ id, text, source }) => ({ id, text: text.trim(), category: topicOf(text), source }));
  const dreams: Item[] = (d.review?.dreams ?? []).filter((x) => x.selected && x.text.trim()).map(({ id, text, category, source }) => ({ id, text: text.trim(), category, source }));
  if (dreams.length !== 3) throw new Error('Pick your 3 Dreams');
  if (gives.length !== 3) throw new Error('Pick your 3 Gives');
  return {
    eventId: d.eventId,
    completedAt: now,
    mode: d.mode ?? 'typed',
    profile: {
      northStar: d.review?.northStar.trim() ?? '',
      dreams,
      gives,
      givesStatus: gives.length ? 'ready' : 'pending',
      givesBannerSeen: false,
      linkedin: d.linkedin.trim(),
      resume: d.resume,
      links: d.links,
      visibility: { linkedin: false, instagram: false, website: false, youtube: false },
      raw:
        d.mode === 'coaching'
          ? { mode: 'coaching', coaching: d.coaching }
          : { mode: 'typed', typed: d.typed, followups: d.followups.questions.map((q, i) => ({ q, a: d.followups.skipped[i] ? '' : d.followups.answers[i] ?? '', dream: d.followups.dreams[i] })) },
      updatedAt: now,
    },
    dismissed: [],
    dismissedTopics: [],
    accepted: {},
  };
}

/** overwrite=false keeps an existing membership's dreams and gives for this event. */
export function finalizeDraft(s: StoreState, d: Draft, opts: { existingId?: string; overwrite: boolean; googleConnected: boolean }): { next: StoreState; id: string } {
  const fresh = membershipFromDraft(d);
  const now = new Date().toISOString();
  const existing = opts.existingId ? s.attendee.accounts[opts.existingId] : undefined;
  let acct: LocalAccount;
  if (existing) {
    const had = existing.memberships.find((m) => m.eventId === d.eventId);
    const memberships = had
      ? existing.memberships.map((m) => (m.eventId === d.eventId ? (opts.overwrite ? { ...fresh, dismissed: m.dismissed, dismissedTopics: m.dismissedTopics, accepted: m.accepted, outcomes: m.outcomes } : m) : m))
      : [...existing.memberships, fresh];
    acct = { ...existing, memberships, activeEventId: d.eventId, googleConnected: existing.googleConnected || opts.googleConnected };
  } else {
    acct = {
      id: uid('acct'),
      firstName: d.account.firstName.trim(),
      lastName: d.account.lastName.trim(),
      email: d.account.email.trim(),
      method: d.account.method,
      googleConnected: opts.googleConnected,
      createdAt: now,
      notify: { newMatch: true, newMessage: true },
      memberships: [fresh],
      activeEventId: d.eventId,
      threadIds: [],
    };
  }
  const next: StoreState = {
    ...s,
    role: 'attendee',
    joinedEvents: s.joinedEvents,
    attendee: { accounts: { ...s.attendee.accounts, [acct.id]: acct }, sessionId: acct.id },
  };
  return { next, id: acct.id };
}

export function removeAccount(s: StoreState, id: string): StoreState {
  const a = s.attendee.accounts[id];
  if (!a) return s;
  const accounts = { ...s.attendee.accounts };
  delete accounts[id];
  const sent = { ...s.sent };
  a.threadIds.forEach((t) => delete sent[t]);
  return {
    ...s,
    sent,
    extraThreads: s.extraThreads.filter((t) => !a.threadIds.includes(t.id)),
    extraMatches: s.extraMatches.filter((m) => m.aId !== `acct:${id}`),
    attendee: { accounts, sessionId: s.attendee.sessionId === id ? null : s.attendee.sessionId },
  };
}
