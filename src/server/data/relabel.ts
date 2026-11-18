import {checked,db,rpc} from './client.js';
import {referenceData,recordUnknown,recordDisagreement} from './reference.js';
import {providerForScope} from '../ai/index.js';
import {sideChips,emptyLabels,fingerprint,proofStrength,validateTaxonomy} from '../labeling/normalize.js';
import {labelSchema,type Slots} from '../labeling/types.js';
import {LABEL_VERSION} from '../config.js';
import type {AIProvider} from '../ai/types.js';

export async function relabelEntry(entry:{id:string;current_version_id:string;scope_id:string;side:'dream'|'give';entry_versions:any},provider?:AIProvider){
 const v=entry.entry_versions,slots=v.slots as Slots,ref=await referenceData();
 const previous=checked(await db().from('entry_labels').select('category,category_source')
  .eq('entry_version_id',v.id).single());
 if(!previous)throw new Error('Missing current labels');
 const category=previous.category_source==='user'?previous.category:undefined;
 const chips={...sideChips(entry.side,v.template_id,slots,ref.chips),proof_strength:entry.side==='dream'?null:proofStrength(slots.proof?.value??'')};
 const classified=await (provider??providerForScope(entry.scope_id)).labelEntry({
  side:entry.side,accepted_text:v.accepted_text,slots,chips,taxonomy:ref.terms,category,
 });
 const labels=labelSchema.parse({...emptyLabels(),...classified,...chips,
  ...(category?{category,category_source:'user'}:{}),label_version:LABEL_VERSION});
 const {unknown}=validateTaxonomy(labels,ref.terms);
 labels.matching_fingerprint=fingerprint(labels);
 const version=await rpc<string>('relabel_entry',{p_entry:entry.id,p_expected:v.id,p_labels:labels});
 await recordUnknown(unknown,version);
 if(category&&category!==classified.category)await recordDisagreement(version,category,classified.category,classified.category_confidence);
 return version;
}
