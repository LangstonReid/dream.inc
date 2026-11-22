import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import type {Person} from '@/data/types';
import type {AccountMatch,MatchContext} from '../attendee/portfolio';
import {introMailto} from '../attendee/matching';
import {captureRequest} from './data';
import {liveEnabled} from './client';
import {organizerCard,pairId,type OrganizerMatch,type Pair} from './organizer-matching';

interface Room {scope:string;completed:number;minimumMembers:number;pending:number;names:Record<string,string>;pairs:Pair[];matchingPaused:boolean;matchesMade:number;introsAccepted:number}
const empty:Room={scope:'',completed:0,minimumMembers:20,pending:0,names:{},pairs:[],matchingPaused:false,matchesMade:0,introsAccepted:0};
export function useLiveRoomMatches(eventId:string,band:number){
  const [room,setRoom]=useState<Room>(empty),[error,setError]=useState('');
  const generation=useRef(0);
  const loadedFor=useRef('');
  const key=`${eventId}:${band}`;
  const refresh=useCallback(async()=>{
    if(!liveEnabled||!eventId)return;
    const current=++generation.current;
    try{
      const result=await captureRequest<Room>('matches',{eventId,band});
      if(current===generation.current){loadedFor.current=key;setRoom(result);setError('');}
    }catch(e){if(current===generation.current)setError(e instanceof Error?e.message:'Could not load matches');}
  },[eventId,band,key]);
  useEffect(()=>{
    if(!liveEnabled||!eventId)return;
    setRoom(empty);void refresh();const timer=window.setInterval(()=>void refresh(),4000);
    return()=>{window.clearInterval(timer);generation.current++;};
  },[eventId,refresh]);
  const act=async(ids:string[],action:'accept'|'skip'|'seen')=>{
    if(loadedFor.current!==key)throw Error('Please wait for this community to load');
    for(const id of ids){
      const p=room.pairs.find(p=>pairId(p)===id);if(!p)continue;
      await captureRequest(action,{scope:room.scope,a:p.person_a,b:p.person_b});
    }
    await refresh();
  };
  const current=loadedFor.current===key?room:empty;
  const matches:OrganizerMatch[]=current.pairs.map(p=>organizerCard(p,eventId));
  return {...current,error,matches,refresh,act};
}
export interface Accepted {id:string;conversationId?:string|null;eventId:string;personId:string;name:string;mine:string;theirs:string;direction:'help-you'|'help-other';explanation:string;createdAt:string;accepted:boolean;declined:boolean;unlocked:boolean;email:string|null;links:Record<string,string>;host:string;score:number}
export function useLiveAttendeeMatches(accountId?:string){
  const [rows,setRows]=useState<Accepted[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(liveEnabled);
  const generation=useRef(0);
  const loadedFor=useRef<string|undefined>(undefined);
  const refresh=useCallback(async()=>{
    if(!liveEnabled||!accountId)return;
    const current=++generation.current;
    try{const data=await captureRequest<Accepted[]>('matches');if(current===generation.current){loadedFor.current=accountId;setRows(data);setError('');}}
    catch(e){if(current===generation.current)setError(e instanceof Error?e.message:'Could not load matches');}
    finally{if(current===generation.current)setLoading(false);}
  },[accountId]);
  useEffect(()=>{loadedFor.current=undefined;setRows([]);setError('');setLoading(liveEnabled&&!!accountId);void refresh();const timer=window.setInterval(()=>void refresh(),10000);return()=>{window.clearInterval(timer);generation.current++;};},[refresh,accountId]);
  const matches=useMemo(()=>{
    const grouped=new Map<string,MatchContext[]>();
    for(const row of loadedFor.current===accountId?rows:[]){
      const person:Person={id:row.id,name:row.name,bio:row.unlocked?[row.email,...Object.values(row.links)].filter(Boolean).join(' · '):'',trying:'',help:'',dream:row.direction==='help-other'?row.theirs:'',
        dreamShort:'',theme:'',give:row.direction==='help-you'?row.theirs:'',giveShort:row.direction==='help-you'?row.theirs:'',
        giveCategory:'Advice',eventIds:[row.eventId],status:'network',joinedAt:row.createdAt};
      const context:MatchContext={eventId:row.eventId,match:{id:row.id,person,direction:row.direction,strength:row.score>=75?'Strong':'Good',
        score:row.score/10,mine:row.mine,theirs:row.theirs,topic:'general',explanation:row.explanation,createdAt:row.createdAt,
        intro:{accepted:row.accepted,declined:row.declined,unlocked:row.unlocked,email:row.email,links:row.links,mailto:introMailto(row),conversationId:row.conversationId}}};
      // Live routes identify the durable match, never a person who might have
      // several distinct introductions and matched versions.
      grouped.set(row.id,[context]);
    }
    return [...grouped].map(([personId,contexts]):AccountMatch=>{contexts.sort((a,b)=>b.match.score-a.match.score);return {key:personId,personId,best:contexts[0],contexts};});
  },[rows,accountId]);
  return {matches,error,loading,accepted:new Set((loadedFor.current===accountId?rows:[]).filter(r=>r.accepted).map(r=>r.id)),
    respond:async(id:string,accept:boolean)=>{await captureRequest(accept?'accept-intro':'decline-intro',{id});await refresh();}};
}
