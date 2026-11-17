import {checked,db,rpc} from './client.js';
import {referenceData,recordUnknown,recordDisagreement} from './reference.js';
import {prepareEntry} from './entries.js';
import {labelSchema,type Slots,type LabelRow} from '../labeling/types.js';
import {sideChips,counterpart,proofStrength} from '../labeling/normalize.js';
import {estimatePreparationCents} from '../ai/openai.js';
import {LABEL_MODEL,OPENAI_EMBEDDING_SPACE} from '../ai/models.js';

interface Version {id:string;slots:Slots;template_id:string;raw_text:string;accepted_text:string}
export interface SwitchEntry {id:string;scope_id:string;organization_id:string;side:'dream'|'give';position:number;state:string;version:Version;labels?:LabelRow;ready:boolean}
export async function providerSwitchInventory():Promise<SwitchEntry[]>{
  const inventory:SwitchEntry[]=[];
  for(let offset=0;;offset+=500){
    const rows=checked(await db().from('entries').select('id,scope_id,side,position,state,current_version_id,entry_versions!entries_current_version(*),scopes(organization_id)')
      .neq('state','deleted').not('current_version_id','is',null).order('id').range(offset,offset+499))??[];
    if(!rows.length)break;
    const ids=rows.map(e=>e.current_version_id);
    const labels=checked(await db().from('entry_labels').select('*').in('entry_version_id',ids))??[];
    const embeds=checked(await db().from('entry_embeddings').select('entry_version_id,kind,embedding_space').in('entry_version_id',ids).range(0,999))??[];
    for(const row of rows){
      const version=row.entry_versions as unknown as Version;
      const label=labels.find(l=>l.entry_version_id===version.id);
      const parsed=label?labelSchema.parse(Object.fromEntries(Object.keys(labelSchema.shape).map(k=>[k,label[k]]))):undefined;
      const typed=Object.values(version.slots).some(s=>s.source==='typed');
      inventory.push({id:row.id,scope_id:row.scope_id,organization_id:(row.scopes as any).organization_id,side:row.side as 'dream'|'give',
        position:row.position,state:row.state,version,labels:parsed,
        ready:!!parsed&&embeds.filter(b=>b.entry_version_id===version.id&&b.embedding_space===OPENAI_EMBEDDING_SPACE).length===2&&(!typed||parsed.labeler===LABEL_MODEL)});
    }
    if(rows.length<500)break;
  }
  return inventory;
}
export async function providerSwitchPlan(entries:SwitchEntry[]){
  const ref=await referenceData(),costs=new Map<string,number>();
  for(const entry of entries){
    const v=entry.version,chips={...sideChips(entry.side,v.template_id,v.slots,ref.chips),proof_strength:entry.side==='dream'?null:proofStrength(v.slots.proof?.value??'')};
    const cents=await estimatePreparationCents({side:entry.side,accepted_text:v.accepted_text,slots:v.slots,chips,taxonomy:ref.terms},
      [v.accepted_text,counterpart(entry.side,v.slots)],Object.values(v.slots).some(s=>s.source==='typed'));
    costs.set(entry.organization_id,(costs.get(entry.organization_id)??0)+cents);
  }
  const metrics=await rpc<{monthly_spend_by_organization:{organization_id:string;remaining_cents:number;budget_cents:number}[]}>('matching_admin_metrics');
  return [...costs].map(([organization_id,estimated_cents])=>({organization_id,estimated_cents,
    ...metrics.monthly_spend_by_organization.find(o=>o.organization_id===organization_id)}));
}
export async function refreshProviderVersion(lease:string,entry:SwitchEntry){
  const v=entry.version;
  const prepared=await prepareEntry(entry.scope_id,entry.side,entry.position,v.slots,v.template_id,v.raw_text,v.accepted_text,
    entry.labels?.category_source==='user'?entry.labels.category:undefined);
  const version=await rpc<string>('refresh_provider_version',{p_lease:lease,p_entry:entry.id,p_expected:v.id,p_labels:prepared.labels,
    p_full:prepared.full,p_counterpart:prepared.counterpart,p_space:prepared.space});
  await recordUnknown(prepared.unknown,version);
  if(prepared.disagreement)await recordDisagreement(version,entry.labels!.category,prepared.disagreement,prepared.labels.category_confidence);
}
export async function beginProviderSwitch(lease:string){await rpc('begin_provider_switch',{p_lease:lease});}
export async function finishProviderSwitch(lease:string,success:boolean){await rpc('finish_provider_switch',{p_lease:lease,p_success:success,p_label_model:LABEL_MODEL});}
