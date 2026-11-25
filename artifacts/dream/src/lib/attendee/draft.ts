import type { Draft, Step } from './types';
import { uid } from './text';
import { demoMode, colivingDemo } from '../runtime-mode';

const TTL = 48 * 3600e3;
const key = (eventId: string) => `${colivingDemo?'dream-showcase-draft-coliving-v2':demoMode?'dream-showcase-draft-v1':'attendee-draft-v1'}:${eventId}`;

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
    schema: 2,
    typed: ['', '', ''],
    legacyTyped: [],
    followups: { questions: [], answers: [], skipped: [], index: 0, sourceKey: '', dreams: [] },
    coaching: { situation: [], hardest: [], progress: [], people: [], other: '' },
    review: null,
    linkedin: '',
    resume: null,
    sourceText: '',
    extraction: null,
    structure: null,
    contributions: null,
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
    return migrateDraft(d);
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

/** Email navigation must never discard an answer that only exists in memory. */
export function persistDraftForAuth(d: Draft): boolean {
  const saved=saveDraft(d);
  try { return localStorage.getItem(key(d.eventId))===JSON.stringify(saved); }
  catch { return false; }
}

/**
 * Brings older saved drafts forward. Pre-schema-2 drafts stored obstacle/win in typed[1]/[2];
 * those are moved to legacyTyped (shown to the attendee for recovery), never treated as dreams.
 */
export function migrateDraft(d: Draft): Draft {
  let next: Draft = { ...d, sourceText: d.sourceText ?? '', extraction: d.extraction ?? null, structure: d.structure ?? null, contributions: d.contributions ?? null, legacyTyped: d.legacyTyped ?? [] };
  if (d.schema !== 2) {
    const legacy = [
      { label: 'What was standing in the way', text: (d.typed?.[1] ?? '').trim() },
      { label: 'What would make 3 months a win', text: (d.typed?.[2] ?? '').trim() },
      ...(d.mode === 'typed' ? [
        ...(d.followups?.questions ?? []).map((q, i) => ({ label: `Earlier follow-up: ${q}`, text: d.followups.answers[i]?.trim() ?? '' })),
        ...(d.review?.dreams ?? []).map((dream, i) => ({ label: `Earlier reviewed dream ${i + 1}`, text: dream.text.trim() })),
        { label: 'Earlier North Star', text: d.review?.northStar.trim() ?? '' },
      ] : []),
    ].filter((x) => x.text);
    const stepBack = d.mode === 'typed' && !['mode', 'typed'].includes(d.step);
    const needsBackground = d.mode === 'coaching' && ['how', 'account'].includes(d.step);
    next = {
      ...next,
      schema: 2,
      typed: [d.typed?.[0] ?? '', '', ''],
      legacyTyped: [...(next.legacyTyped ?? []), ...legacy],
      followups: { questions: [], answers: [], skipped: [], index: 0, sourceKey: '', dreams: [] },
      review: d.mode === 'typed' ? null : d.review,
      step: stepBack ? 'typed' : needsBackground ? 'background' : d.step,
      history: stepBack ? d.history.filter((s) => s === 'mode') : needsBackground ? d.history.filter((s) => !['background', 'links', 'how', 'account'].includes(s)) : d.history,
    };
  }
  if (!Array.isArray(next.followups.dreams) || next.followups.dreams.length !== next.followups.questions.length) {
    next = { ...next, followups: { questions: [], answers: [], skipped: [], index: 0, sourceKey: '', dreams: [] } };
    if (next.step === 'followups') next = { ...next, step: 'typed' };
  }
  if (next.review && next.review.selectionPolicy !== 2) {
    // Older drafts auto-checked every suggestion. Clear the checks once, keep every word.
    const hadChecks = next.review.dreams.some((x) => x.selected);
    next = { ...next, review: { ...next.review, dreams: next.review.dreams.map((x) => ({ ...x, selected: false })), selectionPolicy: 2, policyNotice: hadChecks } };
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
  background: 1, structure: 1, links: 1, contributions: 1, how: 2, account: 2,
};
