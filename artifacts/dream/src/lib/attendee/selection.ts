// Review selection rules and the step gate that stops resumed drafts from skipping a required review.
import type { Draft, DraftDream, Step } from './types';
import { MIN_SOURCE_CHARS, approvedGives, sourceKeyOf } from './contributions';
import { structureProblem, structuredText } from './structure';

export const MIN_DREAMS = 3;
export const MAX_DREAMS = 5;

export type SelectionTone = 'under' | 'ok' | 'over' | 'blank' | 'north-star';

export function selectionState(r: { northStar: string; dreams: DraftDream[] }) {
  const picked = r.dreams.filter((x) => x.selected);
  const count = picked.length;
  const blank = picked.filter((x) => !x.text.trim()).length;
  let tone: SelectionTone;
  let message: string;
  if (count < MIN_DREAMS) {
    tone = 'under';
    message = `Select ${MIN_DREAMS - count} more to continue. You need at least ${MIN_DREAMS}.`;
  } else if (count > MAX_DREAMS) {
    tone = 'over';
    message = `Uncheck ${count - MAX_DREAMS} to continue. ${MAX_DREAMS} is the most you can pursue at once.`;
  } else if (blank) {
    tone = 'blank';
    message = blank === 1 ? 'One checked dream is empty. Write it or uncheck it.' : `${blank} checked dreams are empty. Write them or uncheck them.`;
  } else if (!r.northStar.trim()) {
    tone = 'north-star';
    message = 'Write your North Star at the top to continue.';
  } else {
    tone = 'ok';
    message = count === MAX_DREAMS ? `${count} selected, the most you can pursue. Ready to continue.` : `${count} selected. Ready to continue.`;
  }
  return { count, blank, tone, message, valid: tone === 'ok' };
}

export function structureReady(d: Draft): boolean {
  const s = d.structure;
  return !!s && s.approved && s.sourceKey === sourceKeyOf(d.sourceText ?? '') && !structureProblem(s.sections);
}

/** Text that contribution suggestions are built from: only the approved overview. */
export function approvedStructureText(d: Draft): string {
  return structureReady(d) ? structuredText(d.structure?.sections).trim() : '';
}

const ORDER: Step[] = ['review', 'background', 'structure', 'links', 'contributions', 'how', 'account'];

/** Earliest step that still needs the attendee, when the current step is past it. Null when the current step is allowed. */
export function gateStep(d: Draft): Step | null {
  const i = ORDER.indexOf(d.step);
  if (i <= 0) return null;
  if (!d.review) return 'drafting';
  if (!selectionState(d.review).valid) return 'review';
  if (i <= 1) return null;
  if ((d.sourceText ?? '').trim().length < MIN_SOURCE_CHARS) return 'background';
  if (i <= 2) return null;
  if (!structureReady(d)) return 'structure';
  if (i <= 4) return null;
  const c = d.contributions;
  if (!c || c.sourceKey !== sourceKeyOf(approvedStructureText(d)) || !(approvedGives(c.items).length || c.confirmedNone)) return 'contributions';
  return null;
}
