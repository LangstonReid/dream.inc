import type { Draft, Step } from './types';
import { uid } from './text';

const TTL = 48 * 3600e3;
const key = (eventId: string) => `attendee-draft-v1:${eventId}`;

export function newDraft(eventId: string): Draft {
  const now = new Date();
  return {
    v: 1,
    id: uid('s'),
    eventId,
    step: 'mode',
    history: [],
    startedAt: now.toISOString(),
    updatedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + TTL).toISOString(),
    mode: null,
    typed: ['', '', ''],
    followups: { questions: [], answers: [], skipped: [], index: 0, sourceKey: '' },
    coaching: { situation: [], hardest: [], progress: [], people: [], other: '' },
    review: null,
    linkedin: '',
    resume: null,
    links: { instagram: '', website: '', youtube: '' },
    account: { firstName: '', lastName: '', email: '', method: 'email' },
  };
}

export function loadDraft(eventId: string): Draft | null {
  try {
    const raw = localStorage.getItem(key(eventId));
    if (!raw) return null;
    const d = JSON.parse(raw) as Draft;
    if (d.v !== 1 || d.eventId !== eventId || new Date(d.expiresAt).getTime() < Date.now()) {
      localStorage.removeItem(key(eventId));
      return null;
    }
    return d;
  } catch {
    return null;
  }
}

/** Saves on every change. Expiry slides 48h from the latest activity. */
export function saveDraft(d: Draft): Draft {
  const now = new Date();
  const next = { ...d, updatedAt: now.toISOString(), expiresAt: new Date(now.getTime() + TTL).toISOString() };
  try {
    localStorage.setItem(key(d.eventId), JSON.stringify(next));
  } catch {
    /* storage full: keep in memory */
  }
  return next;
}

export function clearDraft(eventId: string) {
  try {
    localStorage.removeItem(key(eventId));
  } catch {
    /* ignore */
  }
}

export const STEP_SECTION: Record<Step, 0 | 1 | 2> = {
  mode: 0, typed: 0, followups: 0, 'coach-1': 0, 'coach-2': 0, 'coach-3': 0, 'coach-4': 0, drafting: 0, review: 0,
  background: 1, links: 1, how: 2, account: 2,
};
