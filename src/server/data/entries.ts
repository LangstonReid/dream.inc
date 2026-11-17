import { z } from 'zod';
import { checked,db,rpc,requireMember } from './client.js';
import { referenceData,recordDisagreement,recordUnknown } from './reference.js';
import { providerForScope } from '../ai/index.js';
import { sideChips,counterpart,emptyLabels,fingerprint,proofStrength,validateTaxonomy } from '../labeling/normalize.js';
import { labelSchema,slotSchema,type Slots } from '../labeling/types.js';
import { CATEGORIES } from '../config.js';

export async function saveEntry(personId:string,scopeId:string,side:'dream'|'give',position:number,slots:Slots,templateId:string,rawText:string,acceptedText:string,category?:string) {
  z.string().uuid().parse(personId);z.string().uuid().parse(scopeId);z.enum(['dream','give']).parse(side);
  z.number().int().min(1).max(3).parse(position);slotSchema.parse(slots);
  z.string().min(3).max(2000).parse(acceptedText);z.string().max(8000).parse(rawText);
  await requireMember(personId,scopeId);
  const prepared=await prepareEntry(scopeId,side,position,slots,templateId,rawText,acceptedText,category);
  const version=await rpc<string>('save_entry',{p_person:personId,p_scope:scopeId,p_side:side,p_position:position,p_slots:slots,
    p_template:templateId,p_raw:rawText,p_text:acceptedText,p_labels:prepared.labels,
    p_full:prepared.full,p_counterpart:prepared.counterpart,p_space:prepared.space});
  await recordUnknown(prepared.unknown,version);
  if(prepared.disagreement)await recordDisagreement(version,category!,prepared.disagreement,prepared.labels.category_confidence);
  return version;
}
export async function prepareEntry(scopeId:string,side:'dream'|'give',position:number,slots:Slots,templateId:string,rawText:string,acceptedText:string,category?:string) {
  const ref=await referenceData();
  const chips={...sideChips(side,templateId,slots,ref.chips),proof_strength:side==='dream'?null:proofStrength(slots.proof?.value??'')};
  const provider=providerForScope(scopeId);
  const suppliedCategory=category&&CATEGORIES.includes(category as typeof CATEGORIES[number])?category:undefined;
  const typed=Object.values(slots).some(s=>s.source==='typed');
  const classified=typed?await provider.labelEntry({side,accepted_text:acceptedText,slots,chips,taxonomy:ref.terms,category:suppliedCategory}):{...emptyLabels(),...chips,labeler:'chips'};
  const disagreement=suppliedCategory&&suppliedCategory!==classified.category?classified.category:null;
  const labels=labelSchema.parse({...emptyLabels(),...classified,...chips,
    ...(suppliedCategory?{category:suppliedCategory,category_source:'user'}:{}),
    proof_strength:chips.proof_strength});
  const validated=validateTaxonomy(labels,ref.terms);
  labels.matching_fingerprint=fingerprint(labels);
  const vectors=await provider.embed([acceptedText,counterpart(side,slots)]);
  if(vectors.length!==2||vectors.some(v=>v.length!==1536||v.some(n=>!Number.isFinite(n))))throw new Error('Invalid embeddings');
  return {side,position,slots,template:templateId,raw:rawText,text:acceptedText,labels,
    full:JSON.stringify(vectors[0]),counterpart:JSON.stringify(vectors[1]),space:provider.embeddingSpace,
    unknown:validated.unknown,disagreement};
}
export async function deleteEntry(personId:string,entryId:string) {
  return rpc<void>('delete_entry',{p_person:personId,p_entry:entryId});
}
export async function completeOnboarding(personId:string,scopeId:string) {
  await requireMember(personId,scopeId);
  return rpc<void>('complete_onboarding',{p_person:personId,p_scope:scopeId});
}
export async function currentEntries(scopeId:string) {
  return checked(await db().from('entries').select('*,entry_versions!entries_current_version(*)').eq('scope_id',scopeId));
}
