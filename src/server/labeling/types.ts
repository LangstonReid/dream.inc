import { z } from 'zod';
import { CATEGORIES, MODALITIES } from '../config.js';

export const labelSchema = z.object({
  category: z.enum(CATEGORIES), category_source: z.enum(['user','classifier']),
  category_confidence: z.number().min(0).max(1).nullable(),
  sub_template: z.string().nullable(), modality: z.enum(MODALITIES),
  domain_tags: z.array(z.string()), who_tags: z.array(z.string()),
  provider_tags: z.array(z.string()), who_for_tags: z.array(z.string()),
  self_tags: z.array(z.string()), stage_tags: z.array(z.string()),
  entities: z.array(z.string()), tags_raw: z.array(z.string()),
  geo: z.object({region:z.string()}).nullable(), remote_ok:z.boolean(),
  urgency:z.enum(['this_month','3_months','this_year','no_rush']).nullable(),
  capacity_n:z.number().int().positive().nullable(), cadence:z.string().nullable(),
  proof_strength:z.number().int().min(0).max(3).nullable(),
  specificity:z.number().min(0).max(1), flags:z.array(z.string()), language:z.string(),
  matching_fingerprint:z.string(), label_version:z.number().int(), labeler:z.string(),
}).strict();
export type LabelRow = z.infer<typeof labelSchema>;
export interface Slot { value:string; source:'chip'|'typed'; chip?:string }
export type Slots = Record<string,Slot>;
export interface Term { id:string; kind:'domain'|'role'|'stage'|'geo'; canonical:string; synonyms:string[] }
export interface Chip {template_id:string;slot:string;chip_text:string;labels:Partial<LabelRow>}
export interface LabelInput {side:'dream'|'give';accepted_text?:string;slots:Slots; chips:Partial<LabelRow>; taxonomy:Term[]; category?:string}
export const slotSchema=z.record(z.string(),z.object({value:z.string().max(4000),source:z.enum(['chip','typed']),chip:z.string().optional()}).strict());
