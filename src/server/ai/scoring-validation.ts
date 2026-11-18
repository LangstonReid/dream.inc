import {z} from 'zod';
import type {ScoredCandidate} from './types.js';

export const MAX_REASON_WORDS=20;
export class ScoreValidationError extends Error {
  constructor(readonly code='invalid_scores'){
    super(`Score response validation failed (${code})`);
    this.name='ScoreValidationError';
  }
}
export const scoredCandidatesSchema=z.array(z.object({
  candidateId:z.string(),
  dims:z.object({direct:z.number().finite().min(0).max(100),indirect:z.number().finite().min(0).max(100),
    velocity:z.number().finite().min(0).max(100),context:z.number().finite().min(0).max(100),
    actionability:z.number().finite().min(0).max(100)}).strict(),
  total:z.number().int().min(0).max(100),
  reason:z.string().refine(s=>!!s.trim()&&s.trim().split(/\s+/).length<=MAX_REASON_WORDS&&
    !s.includes('\0')&&Buffer.from(s,'utf8').toString('utf8')===s),
}).strict());

// Validate the entire response before any database write. Never attach the
// provider response or attendee text to a durable error/log.
export function validateScoreBatch(value:unknown,expectedIds:string[]):ScoredCandidate[] {
  const parsed=scoredCandidatesSchema.safeParse(value);
  if(!parsed.success)throw new ScoreValidationError();
  const ids=parsed.data.map(s=>s.candidateId);
  if(ids.length!==expectedIds.length||new Set(ids).size!==ids.length||
      ids.some(id=>!expectedIds.includes(id)))throw new ScoreValidationError('candidate_tokens');
  return parsed.data.map(row=>({...row,reason:row.reason.replaceAll('\u2014','-')}));
}

export const SCORING_FORMAT_RETRY_INSTRUCTION='Formatting correction only. Return exactly one score for every supplied candidate token, with no missing, duplicate or invented tokens. Reasons must be nonempty and at most 12 whitespace-delimited words. Return the exact required JSON object and numeric types. Keep the same scoring judgment and criteria; do not change scores merely to satisfy formatting.';
