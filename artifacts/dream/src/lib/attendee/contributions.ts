// Rule-based, browser-only contribution suggestions. Grounded only in the attendee's own
// background text: never in their dreams, URLs, or file names.
import type { ContributionStats, DraftGive } from './types';
import { clip, hashKey, lowerFirst, sentence, uid } from './text';

export const MIN_SOURCE_CHARS = 80;

export const VERB = /\b(led|lead|leading|managed|manage|managing|built|building|designed|launched|founded|co-founded|cofounded|ran|running|taught|teaching|coached|mentored|grew|scaled|negotiated|wrote|published|developed|implemented|sold|closed|raised|organized|organised|produced|directed|trained|hired|recruited|edited|analyzed|analysed|created|oversaw|owned|shipped|treated|cooked|consulted|advised|supervised|delivered|coordinated|reduced|increased|improved|opened|curated|facilitated|performed|restored|installed|repaired|drafted|litigated|audited|prepared|served|volunteered)\b/i;
export const ROLE = /\b(manager|engineer|designer|nurse|teacher|director|founder|co-founder|consultant|analyst|developer|chef|cook|lawyer|attorney|paralegal|accountant|bookkeeper|writer|editor|producer|coordinator|specialist|lead|head|owner|officer|associate|assistant|scientist|researcher|therapist|architect|artist|photographer|recruiter|marketer|strategist|advisor|adviser|instructor|professor|lecturer|physician|doctor|pharmacist|dentist|hygienist|electrician|plumber|contractor|planner|organizer|organiser|principal|partner|president|vp|ceo|cto|coo|cfo|barista|baker|farmer|pastor|counselor|social worker|librarian|technician|mechanic|pilot|journalist|reporter|musician|stylist|realtor|agent|broker|trainer|coach|curator|administrator|operator|buyer|merchandiser)\b/i;
const SKILL_HEAD = /^(skills|top skills|core skills|key skills|expertise|areas of expertise|tools|technologies|tech stack|languages|certifications|licenses|specialties|specialities|competencies|proficiencies)\s*[:\-–]?\s*(.*)$/i;
const NOISE = /(https?:\/\/|www\.|@[a-z0-9-]+\.|\+?\d[\d\s().-]{7,}\d|linkedin\.com|page \d+ of \d+)/i;

export function sourceKeyOf(text: string): string {
  return hashKey(['src', text.trim().replace(/\s+/g, ' ')]);
}

function lineSplit(raw: string): string[] {
  return raw
    .split(/\r?\n|\s[•▪●◦]\s|^[•▪●◦-]\s/m)
    .flatMap((l) => (l.length > 220 ? l.split(/(?<=[.;])\s+(?=[A-Z])/) : [l]))
    .map((l) => l.replace(/^[\s•▪●◦*–-]+/, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function splitSkills(s: string): string[] {
  return s.split(/[,;|•·]/).map((x) => x.trim().replace(/\.$/, '')).filter((x) => x.length >= 2 && x.length <= 40 && !VERB.test(x) && !NOISE.test(x));
}

function listPhrase(items: string[]): string {
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export interface Inferred {
  items: Omit<DraftGive, 'id'>[];
  stats: ContributionStats;
}

export function inferContributions(raw: string): Inferred {
  const lines = lineSplit(raw);
  const roles: { text: string; evidence: string }[] = [];
  const exp: { text: string; evidence: string }[] = [];
  const skills: string[] = [];
  const skillEvidence: string[] = [];
  let skillLines = 0;
  let inSkills = 0;

  for (const line of lines) {
    if (NOISE.test(line) && line.length < 60) continue;
    const head = line.match(SKILL_HEAD);
    if (head) {
      skillLines += 1;
      const rest = splitSkills(head[2] ?? '');
      skills.push(...rest);
      if (rest.length) skillEvidence.push(line);
      inSkills = rest.length ? 0 : 12;
      continue;
    }
    if (inSkills > 0) {
      if (line.length <= 40 && !VERB.test(line) && !/^(experience|education|summary|about|projects)$/i.test(line)) {
        skills.push(...splitSkills(line));
        skillEvidence.push(line);
        skillLines += 1;
        inSkills -= 1;
        continue;
      }
      inSkills = 0;
    }
    if (NOISE.test(line)) continue;
    const role = line.match(/^(.{3,70}?)\s+(?:at|@|,|\||–|-)\s+([A-Z][^,|–]{1,60}?)(?:\s*[,|–-]|\s+\(?\d{4}|$)/);
    if (role && ROLE.test(role[1]) && !VERB.test(role[1]) && line.length <= 140) {
      roles.push({ text: `Can share what working as ${role[1].trim()} at ${role[2].trim().replace(/[.!?;:]+$/, '')} actually involves`, evidence: line });
      continue;
    }
    if (VERB.test(line) && line.length >= 25 && line.length <= 320) {
      exp.push({ text: `Can share firsthand experience: ${lowerFirst(clip(line, 22))}`, evidence: line });
    }
  }

  const uniqSkills = [...new Map(skills.map((s) => [s.toLowerCase(), s])).values()];
  const skillItems: { text: string; evidence: string }[] = [];
  for (let i = 0; i < Math.min(uniqSkills.length, 6); i += 3) {
    const chunk = uniqSkills.slice(i, i + 3);
    skillItems.push({ text: `Can help with ${listPhrase(chunk)}`, evidence: skillEvidence.find((e) => chunk.some((c) => e.includes(c))) ?? chunk.join(', ') });
  }

  const picked = [...roles.slice(0, 3), ...exp.slice(0, 4), ...skillItems.slice(0, 2)];
  const seen = new Set<string>();
  const items = picked
    .filter((x) => {
      const k = x.text.toLowerCase().replace(/[^a-z]/g, '');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 8)
    .map((x) => ({ text: sentence(x.text), evidence: clip(x.evidence, 32), selected: true, source: 'ai_draft' as const }));

  return {
    items,
    stats: { chars: raw.trim().length, lines: lines.length, roleLines: roles.length, experienceLines: exp.length, skillLines },
  };
}

export function withIds(items: Omit<DraftGive, 'id'>[]): DraftGive[] {
  return items.map((x) => ({ ...x, id: uid('g') }));
}

/** Only checked, non-empty contributions ever leave the draft. */
export function approvedGives(items: DraftGive[] | undefined): DraftGive[] {
  return (items ?? []).filter((x) => x.selected && x.text.trim());
}
