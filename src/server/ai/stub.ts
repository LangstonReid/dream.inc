import { createHash } from 'node:crypto';
import type { AIProvider, Candidate, ScoredCandidate } from './types.js';
import type { LabelInput, LabelRow } from '../labeling/types.js';
import { emptyLabels } from '../labeling/normalize.js';
import { CATEGORIES } from '../config.js';

export function hashedEmbedding(text:string):number[] {
  const v=new Array<number>(1536).fill(0);
  for(const word of text.toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu)??['empty']) {
    const h=createHash('sha256').update(word).digest();
    const bucket=h.readUInt32LE(0)%1536;
    v[bucket]+=(h[4]&1)?1:-1;
  }
  let magnitude=Math.sqrt(v.reduce((s,n)=>s+n*n,0));
  if(!magnitude){v[0]=1;magnitude=1;}
  return v.map(n=>n/magnitude);
}
export class StubProvider implements AIProvider {
  readonly embeddingSpace='stub-bow-v1';
  async labelEntry(input:LabelInput):Promise<LabelRow> {
    const labels={...emptyLabels(),...input.chips,labeler:'stub'};
    const text=Object.values(input.slots).map(s=>s.value).join(' ').toLowerCase();
    for(const t of input.taxonomy) {
      if([t.canonical,...t.synonyms].some(s=>new RegExp(`(^|[^a-z0-9])${s.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}([^a-z0-9]|$)`,'i').test(text))) {
        const key=t.kind==='domain'?'domain_tags':t.kind==='stage'?'stage_tags':t.kind==='role'?'provider_tags':null;
        if(key)labels[key]=[...new Set([...labels[key],t.id])];
      }
    }
    if(!input.chips.modality) labels.modality=/introduc|intro\b/.test(text)?'intro':/fund|invest|\$/.test(text)?'money':/build|design|write|develop/.test(text)?'work':/access|space|tools/.test(text)?'access':'conversation';
    if(!input.chips.category){
      const rules:[RegExp,LabelRow['category']][]=[
        [/invest|fundrais|funding|capital/,'investors'],[/cofound|co-found/,'cofounder'],
        [/hiring|recruit/,'hiring'],[/job|career|interview/,'job'],[/customer|sales|client/,'customers'],
        [/mentor/,'mentor'],[/feedback|critique/,'feedback'],[/learn|training|skill/,'learning'],
        [/partnership|partner/,'partners'],[/collab/,'collab'],[/introduc|\bintro\b/,'intro'],
        [/space|tools|equipment/,'space_tools'],[/stage|speaking|press/,'stage'],[/volunteer|impact/,'impact'],
        [/advice|guidance/,'advice']
      ];
      labels.category=rules.find(([rule])=>rule.test(text))?.[1]??'help';
    }
    if(input.category && CATEGORIES.includes(input.category as typeof CATEGORIES[number])){labels.category=input.category as LabelRow['category'];labels.category_source='user';}
    return labels;
  }
  async embed(texts:string[]):Promise<number[][]>{return texts.map(hashedEmbedding);}
  async scoreCandidates(_dream:string,candidates:Candidate[]):Promise<ScoredCandidate[]> {
    return candidates.map(c=>({candidateId:c.candidateId,total:c.prescore,reason:'stub',
      dims:{direct:c.prescore*.4,indirect:c.prescore*.1,velocity:c.prescore*.1,context:c.prescore*.2,actionability:c.prescore*.2}}));
  }
  async writeIntro(match:import('./types.js').IntroDraft):Promise<string>{
    return match.counterpartSide==='dream'
      ?`${match.dreamer} and ${match.giver} can discuss how their goals fit together.`
      :`${match.dreamer} is looking for help that ${match.giver} has offered to discuss.`;
  }
}
