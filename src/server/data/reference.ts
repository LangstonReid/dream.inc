import { checked,db,rpc } from './client.js';
import type { Chip,Term } from '../labeling/types.js';
let cached:{terms:Term[];chips:Chip[];until:number}|undefined;
export async function referenceData() {
  if(cached&&cached.until>Date.now())return cached;
  const terms=checked(await db().from('taxonomy_terms').select('id,kind,canonical,synonyms')) as Term[];
  const chips=checked(await db().from('chip_tag_map').select('*')) as Chip[];
  cached={terms,chips,until:Date.now()+60000};return cached;
}
export async function recordUnknown(tags:string[],versionId:string) {
  for(const term of tags)await rpc('record_taxonomy_candidate',{p_term:term,p_version:versionId});
}
export async function recordDisagreement(version:string,userCategory:string,classifierCategory:string,confidence:number|null) {
  checked(await db().from('label_disagreements').insert({entry_version_id:version,user_category:userCategory,classifier_category:classifierCategory,confidence}));
}
