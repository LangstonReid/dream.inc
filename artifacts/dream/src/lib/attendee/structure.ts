// Local, rule-based organization of pasted background text into a resume-like overview.
// It only moves the attendee's own words into sections. It never rewrites, summarizes,
// invents roles, dates or credentials, and never drops a line: anything it cannot place
// confidently goes to "Other details".
import type { StructureSection } from './types';
import { MIN_SOURCE_CHARS, ROLE, VERB } from './contributions';
import { uid } from './text';

export const OTHER = 'Other details';
const ORDER = ['Overview', 'Experience', 'Skills', 'Education'];
/** Paragraph pieces longer than this are split at sentence boundaries so each point stays readable. */
export const SPLIT_OVER_CHARS = 200;

const HEADINGS: [RegExp, string][] = [
  [/^(about|about me|summary|profile|professional summary|overview|bio|introduction)$/i, 'Overview'],
  [/^(experience|work experience|professional experience|relevant experience|employment|employment history|work history|career history)$/i, 'Experience'],
  [/^(skills|top skills|core skills|key skills|expertise|areas of expertise|tools|technologies|tech stack|competencies|proficiencies|specialties|specialities)$/i, 'Skills'],
  [/^(education|academic background|qualifications)$/i, 'Education'],
  [/^(certifications?|licenses?|licenses (and|&) certifications|certificates?)$/i, 'Certifications'],
  [/^(projects?|selected projects|portfolio)$/i, 'Projects'],
  [/^(volunteering|volunteer experience|volunteer work)$/i, 'Volunteering'],
  [/^(languages?)$/i, 'Languages'],
  [/^(awards?|honou?rs|honou?rs (and|&) awards|achievements)$/i, 'Awards'],
  [/^(publications?)$/i, 'Publications'],
  [/^(interests|hobbies)$/i, 'Interests'],
];

const EDU = /\b(university|college|bachelor'?s?|master'?s?|mba|ph\.?d|b\.?sc|m\.?sc|b\.a\.|m\.a\.|diploma|degree|graduated|school of|academy|institute of)\b/i;
const DATEISH = /^\(?((19|20)\d{2}|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|present)\b/i;

function headingOf(line: string): { title: string; rest: string } | null {
  const bare = line.replace(/[:\s]+$/, '');
  for (const [re, title] of HEADINGS) if (re.test(bare)) return { title, rest: '' };
  const m = line.match(/^([A-Za-z][A-Za-z &]{1,38}?)\s*:\s+(.+)$/);
  if (m) for (const [re, title] of HEADINGS) if (re.test(m[1].trim())) return { title, rest: m[2].trim() };
  return null;
}

/** Splits into lines and (for long paragraphs) sentences. Only bullet markers and extra spaces are removed. */
export function chunksOf(raw: string): string[] {
  return raw
    .split(/\r?\n|\s[•▪●◦]\s/)
    .map((l) => l.replace(/^[\s•▪●◦*]+/, '').replace(/^[-–]\s+/, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .flatMap((l) => (l.length > SPLIT_OVER_CHARS ? l.split(/(?<=[.!?;])\s+(?=["'(A-Z0-9])/) : [l]))
    .map((l) => l.trim())
    .filter(Boolean);
}

function guess(line: string, prev: string | null): string {
  if (prev === 'Experience' && line.length <= 60 && DATEISH.test(line)) return 'Experience';
  if (EDU.test(line)) return 'Education';
  if (ROLE.test(line) && (/\s(at|@)\s|,|\b(19|20)\d{2}\b|present/i.test(line))) return 'Experience';
  if (new RegExp(`^${VERB.source}`, 'i').test(line)) return 'Experience';
  if (/^(i|i'm|i am|i've|i have|my|me)\b/i.test(line)) return 'Overview';
  return OTHER;
}

export function organize(raw: string): StructureSection[] {
  const buckets = new Map<string, string[]>();
  const push = (t: string, s: string) => {
    if (!buckets.has(t)) buckets.set(t, []);
    buckets.get(t)!.push(s);
  };
  let current: string | null = null;
  let prev: string | null = null;
  for (const line of chunksOf(raw)) {
    const h = headingOf(line);
    if (h) {
      current = h.title;
      if (!buckets.has(h.title)) buckets.set(h.title, []);
      if (h.rest) push(h.title, h.rest);
      prev = h.title;
      continue;
    }
    const t: string = current ?? guess(line, prev);
    push(t, line);
    prev = t;
  }
  const titles = [...buckets.keys()].filter((t) => buckets.get(t)!.length);
  const sorted = [
    ...ORDER.filter((t) => titles.includes(t)),
    ...titles.filter((t) => !ORDER.includes(t) && t !== OTHER),
    ...(titles.includes(OTHER) ? [OTHER] : []),
  ];
  return sorted.map((title) => ({ id: uid('sec'), title, items: buckets.get(title)!.map((text) => ({ id: uid('pt'), text })) }));
}

const SKILLISH = /skill|tool|technolog|language|certif|licen|expertise|competenc|specialt/i;

/** Plain text handed to contribution suggestions. Skills-like sections keep their label so they read as a skills list. */
export function structuredText(sections: StructureSection[] | undefined): string {
  return (sections ?? [])
    .map((s) => {
      const items = s.items.map((i) => i.text.trim()).filter(Boolean);
      return items.map((i) => (SKILLISH.test(s.title) ? `${s.title.trim()}: ${i}` : i)).join('\n');
    })
    .filter(Boolean)
    .join('\n');
}

export function structureProblem(sections: StructureSection[] | undefined): string | null {
  const list = sections ?? [];
  const filled = list.filter((s) => s.items.some((i) => i.text.trim()));
  if (!filled.length) return 'Your overview is empty. Add a point, or rebuild it from your pasted text.';
  if (filled.some((s) => !s.title.trim())) return 'Give every section that has points a title.';
  const n = structuredText(list).length;
  if (n < MIN_SOURCE_CHARS) return `Your overview needs a little more detail: ${MIN_SOURCE_CHARS - n} more characters.`;
  return null;
}
