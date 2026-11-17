import type {Match} from '@/data/types';

export type OrganizerStatus='Suggested'|'Intro sent'|'One said yes'|'Introduced'|'Passed';
export type OrganizerMatch=Match & {organizerStatus?:OrganizerStatus};
export interface Pair {person_a:string;person_b:string;aId:string;bId:string;headline_score:number;reason:string;status:string;computed_at:string;organizer_status:OrganizerStatus;filled:boolean}
export const pairId=(p:Pair)=>`${p.person_a}:${p.person_b}`;
export function organizerCard(p:Pair,eventId:string):OrganizerMatch {
  return {id:pairId(p),eventId,aId:p.aId,bId:p.bId,score:p.headline_score,
    reason:p.reason,status:p.organizer_status==='Suggested'?'pending':p.organizer_status==='Passed'?'skipped':'accepted',
    organizerStatus:p.organizer_status,createdAt:p.computed_at,filled:p.filled};
}
