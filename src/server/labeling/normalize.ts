import { createHash } from 'node:crypto';
import type { Chip, LabelRow, Slots, Term } from './types.js';
import { LABEL_VERSION } from '../config.js';

const norm=(s:string)=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
export const sorted=(a:string[])=>[...new Set(a.map(norm).filter(Boolean))].sort();
const tagKeys=['domain_tags','who_tags','provider_tags','who_for_tags','self_tags','stage_tags','entities'] as const;
function canonical(value:unknown):unknown {
  if(Array.isArray(value)) return value.map(canonical).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
  if(value && typeof value==='object') return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)]));
  return typeof value==='string'?norm(value):value;
}
export function fingerprint(l:LabelRow):string {
  const keys=['category','modality',...tagKeys,'tags_raw','geo','remote_ok','urgency','capacity_n'] as const;
  return createHash('sha256').update(JSON.stringify(canonical(Object.fromEntries(keys.map(k=>[k,l[k]]))))).digest('hex');
}
export function proofStrength(proof:string):number {
  const p=norm(proof);
  if(!p)return 0;
  if(/https?:\/\/|\d/.test(p))return 3;
  if(p.split(/\s+/).length<3 || ['experience','know people','done it before'].includes(p))return 1;
  return 2;
}
export function emptyLabels():LabelRow {
  return {category:'help',category_source:'classifier',category_confidence:null,sub_template:null,modality:'conversation',
    domain_tags:[],who_tags:[],provider_tags:[],who_for_tags:[],self_tags:[],stage_tags:[],entities:[],tags_raw:[],geo:null,
    remote_ok:true,urgency:null,capacity_n:null,cadence:null,proof_strength:0,specificity:.5,flags:[],language:'en',
    matching_fingerprint:'',label_version:LABEL_VERSION,labeler:'chips'};
}
export function chipLabels(template:string,slots:Slots,map:Chip[]):Partial<LabelRow> {
  const result:Record<string,unknown>={};
  for(const [slot,value] of Object.entries(slots)) {
    if(value.source!=='chip')continue;
    const row=map.find(c=>c.template_id===template && c.slot===slot && norm(c.chip_text)===norm(value.chip??value.value));
    if(!row)throw new Error(`Unmapped chip in template ${template}, slot ${slot}`);
    for(const [k,v] of Object.entries(row.labels)) result[k]=Array.isArray(v)?sorted([...(result[k] as string[]??[]),...v]):v;
  }
  return result as Partial<LabelRow>;
}
export function sideChips(side:'dream'|'give',template:string,slots:Slots,map:Chip[]):Partial<LabelRow>{
  const labels=chipLabels(template,slots,map);
  if(slots.who?.source==='chip'){
    const who=chipLabels(template,{who:slots.who},map);
    const roles=sorted([...(who.who_tags??[]),...(who.provider_tags??[])]);
    // WHO is a requested helper on Dreams and the intended recipient on Gives.
    // It is never evidence of the giver's own credentials.
    if(side==='dream')labels.who_tags=sorted([...(labels.who_tags??[]),...roles]);
    else labels.who_for_tags=sorted([...(labels.who_for_tags??[]),...roles]);
    const withoutWho=Object.fromEntries(Object.entries(slots).filter(([key])=>key!=='who'));
    const other=chipLabels(template,withoutWho,map);
    if(other.provider_tags?.length)labels.provider_tags=other.provider_tags;
    else delete labels.provider_tags;
  }
  // Generic historical chip maps must not restore the other side's fields
  // after the model has satisfied its side-specific output contract.
  if(side==='dream'){delete labels.provider_tags;delete labels.who_for_tags;}
  else{delete labels.who_tags;delete labels.self_tags;}
  return labels;
}
export function validateTaxonomy(labels:LabelRow,terms:Term[]):{labels:LabelRow;unknown:string[]} {
  const lookupKey=(s:string)=>norm(s).replace(/[_-]+/g,' ').replace(/\s+/g,' ');
  const lookup=new Map<string,Term>();
  terms.forEach(t=>[t.id,t.canonical,...t.synonyms].forEach(s=>lookup.set(lookupKey(s),t)));
  const unknown:string[]=[];
  for(const key of tagKeys.filter(k=>k!=='entities')) {
    labels[key]=sorted(labels[key].flatMap(tag=>{
      const t=lookup.get(lookupKey(tag));
      if(!t){unknown.push(norm(tag));labels.flags.push(`raw_tag:${key}:${lookupKey(tag)}`);return [];}
      if((key==='domain_tags'&&t.kind!=='domain')||(key==='stage_tags'&&t.kind!=='stage')){unknown.push(norm(tag));return [];}
      if(['who_tags','provider_tags','who_for_tags','self_tags'].includes(key)&&!['role','stage'].includes(t.kind)){unknown.push(norm(tag));return [];}
      return [t.id];
    }));
  }
  labels.entities=sorted(labels.entities);
  labels.tags_raw=sorted([...labels.tags_raw,...unknown].map(lookupKey).filter(t=>!lookup.has(t)));
  unknown.push(...labels.tags_raw);
  return {labels,unknown:sorted(unknown)};
}
export function counterpart(side:'dream'|'give',slots:Slots):string {
  return (side==='dream'?['who','what']:['what','proof','who']).map(k=>slots[k]?.value??'').filter(Boolean).join(' ');
}
