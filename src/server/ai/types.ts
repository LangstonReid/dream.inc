import type { LabelInput, LabelRow } from '../labeling/types.js';
export interface Candidate {candidateId:string; text:string;prescore:number;parts:Record<string,unknown>}
export interface ScoredCandidate {candidateId:string;dims:{direct:number;indirect:number;velocity:number;context:number;actionability:number};total:number;reason:string}
export interface IntroDraft {dream:string;give:string;dreamer:string;giver:string;counterpartSide?:'dream'|'give'}
export interface AIProvider {
  readonly embeddingSpace:string;
  labelEntry(input:LabelInput):Promise<LabelRow>;
  embed(texts:string[]):Promise<number[][]>;
  scoreCandidates(dream:string,candidates:Candidate[],options?:{formatRetry?:boolean}):Promise<ScoredCandidate[]>;
  writeIntro(match:IntroDraft):Promise<string>;
}
