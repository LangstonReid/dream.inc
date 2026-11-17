import {checked,db} from './client.js';
import {referenceData,recordUnknown} from './reference.js';
import {providerForScope} from '../ai/index.js';
import {sideChips,emptyLabels,fingerprint,proofStrength,counterpart,validateTaxonomy} from '../labeling/normalize.js';
import {labelSchema,type Slots} from '../labeling/types.js';
export async function hydrateVersion(entry:{current_version_id:string;scope_id:string;side:'dream'|'give';entry_versions:any}) {
  const version=entry.entry_versions;
  if(!version)return;
  const existing=checked(await db().from('entry_labels').select('entry_version_id').eq('entry_version_id',version.id).maybeSingle());
  const vectors=checked(await db().from('entry_embeddings').select('kind').eq('entry_version_id',version.id))??[];
  if(existing&&vectors.length===2)return;
  const slots=version.slots as Slots;
  const ref=await referenceData();
  const provider=providerForScope(entry.scope_id);
  if(!existing){
    const chips={...sideChips(entry.side,version.template_id,slots,ref.chips),proof_strength:entry.side==='dream'?null:proofStrength(slots.proof?.value??'')};
    const classified=Object.values(slots).some(s=>s.source==='typed')?await provider.labelEntry({side:entry.side,accepted_text:version.accepted_text,slots,chips,taxonomy:ref.terms}):{...emptyLabels(),...chips,labeler:'chips'};
    const labels=labelSchema.parse({...emptyLabels(),...classified,...chips,proof_strength:proofStrength(slots.proof?.value??'')});
    const {unknown}=validateTaxonomy(labels,ref.terms);
    labels.matching_fingerprint=fingerprint(labels);
    checked(await db().from('entry_labels').upsert({entry_version_id:version.id,...labels},{onConflict:'entry_version_id',ignoreDuplicates:true}));
    await recordUnknown(unknown,version.id);
  }
  if(vectors.length!==2){
    const embeds=await provider.embed([version.accepted_text,counterpart(entry.side,slots)]);
    checked(await db().from('entry_embeddings').upsert(['full','counterpart'].map((kind,i)=>({entry_version_id:version.id,kind,embedding:JSON.stringify(embeds[i]),embedding_space:provider.embeddingSpace})),{onConflict:'entry_version_id,kind',ignoreDuplicates:true}));
  }
}
