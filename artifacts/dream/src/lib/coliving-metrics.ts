import type { StoreState } from './store';
import type { AnalyticsRange, AnalyticsPerson, AnalyticsText, CommunityMetrics } from './community-analytics';
import { colivingStories } from '@/data/coliving';
import { people } from '@/data/people';
import { demoIntroductionState, eventPeople, getEvents, getMatches, getThreads } from './selectors';

export function colivingMetrics(state:StoreState,eventId?:string,range:AnalyticsRange='all',now=Date.now()):CommunityMetrics {
  const events=getEvents(state).filter(e=>!e.archivedAt&&(!eventId||e.id===eventId));
  const ids=new Set(events.map(e=>e.id));
  const anchor=events.length?Math.min(...events.map(e=>Date.parse(e.startsAt??e.createdAt))):now;
  const start=range==='all'?-Infinity:anchor;
  const end=range==='all'?now+1:Math.min(now+1,anchor+(range==='night'?1:30)*86400000);
  const inside=(at:string)=>Date.parse(at)>=start&&Date.parse(at)<end;
  const resident=Object.values(state.attendee.accounts).find(a=>a.id==='demo-attendee');
  const list=events.flatMap(e=>eventPeople(e.id,state).filter(p=>inside(p.joinedAt)).map(p=>({p,e})));
  const members:AnalyticsPerson[]=list.map(({p,e})=>({id:p.id,name:p.name,joinedAt:p.joinedAt,shared:p.status==='network',eventId:e.id}));
  const unique=(items:AnalyticsPerson[])=>[...new Map(items.map(p=>[p.id,p])).values()];
  const joined=unique(members),shared=unique(members.filter(p=>p.shared)),known=new Set(shared.map(p=>p.id));
  const matches=getMatches(state).filter(m=>ids.has(m.eventId)&&inside(m.createdAt));
  const approved=matches.filter(m=>m.status==='accepted');
  const unlocked=approved.filter(m=>demoIntroductionState(state,m).unlocked);
  const threads=getThreads(state).filter(t=>unlocked.some(m=>m.id===t.matchId));
  const talking=unlocked.filter(m=>threads.some(t=>t.matchId===m.id&&t.messages.filter(x=>inside(x.at)).length>=3&&new Set(t.messages.filter(x=>inside(x.at)).map(x=>x.from)).size===2));
  const participants=(ms:typeof matches)=>new Set(ms.flatMap(m=>[m.aId,m.bId]).filter(id=>known.has(id)));
  const helped=unlocked.filter(m=>colivingStories[m.id]?.helped);
  const helpedIds=new Set(helped.map(m=>m.aId));
  const texts=(side:'dream'|'give'):AnalyticsText[]=>{
    const out:AnalyticsText[]=[];
    for(const {p,e} of list){
      if(p.status!=='network')continue;
      const membership=p.id==='p000'?resident?.memberships.find(m=>m.eventId===e.id):undefined;
      const items=membership?(side==='dream'?membership.profile.dreams:membership.profile.gives).map(x=>x.text):(side==='dream'?p.dreamEntries:p.giveEntries)??[];
      items.forEach((text,i)=>{
        const item=side==='dream'?membership?.profile.dreams[i]:undefined;
        const checkin=item?state.dreamCheckins[`${resident!.id}:${e.id}:${item.id}`]:undefined;
        const achieved=membership?.outcomes?.some(o=>o.kind==='dream-achieved'&&o.dreamText===text);
        const status=checkin?.status??(achieved||side==='dream'&&i===0&&helped.some(m=>m.aId===p.id&&m.eventId===e.id)?'done':'open');
        if(side==='dream'&&status==='done')helpedIds.add(p.id);
        out.push({id:`${e.id}:${p.id}:${side}:${i}`,personId:p.id,name:p.name,text,category:'community',eventId:e.id,status});
      });
    }
    return eventId?out:[...new Map(out.map(x=>[`${x.personId}:${x.text}`,x])).values()];
  };
  const dreams=texts('dream'),gives=texts('give');
  const themes=(side:'dream'|'give')=>{
    const rows=side==='dream'?dreams:gives;
    return [...new Set(people.map(p=>p.theme))].map(theme=>{
      const examples=rows.filter(t=>people.find(p=>p.id===t.personId)?.theme===theme);
      return {label:theme.charAt(0).toUpperCase()+theme.slice(1),count:examples.length,examples};
    }).filter(x=>x.count).sort((a,b)=>b.count-a.count);
  };
  const dreamThemes=themes('dream'),giveThemes=themes('give');
  const matchedIds=participants(matches.filter(m=>m.status!=='skipped'&&m.status!=='archived'));
  const acceptedIds=participants(unlocked),talkingIds=participants(talking);
  const stages=[
    {key:'joined',label:'Joined',ids:new Set(joined.map(p=>p.id))},
    {key:'shared',label:'Shared Dreams and Gives',ids:new Set(shared.map(p=>p.id))},
    {key:'matched',label:'Got a match',ids:matchedIds},
    {key:'accepted',label:'Both said yes',ids:acceptedIds},
    {key:'talking',label:'Had a real conversation',ids:talkingIds},
    {key:'helped',label:'Reported getting help',ids:helpedIds},
  ].map(s=>({key:s.key,label:s.label,count:s.ids.size,people:joined.filter(p=>s.ids.has(p.id))}));
  const categories=dreamThemes.map(t=>({key:t.label,label:t.label,wanted:t.count,offered:giveThemes.find(g=>g.label===t.label)?.count??0,gap:t.count-(giveThemes.find(g=>g.label===t.label)?.count??0)}));
  const connectors=[...new Set(helped.map(m=>m.bId))].map(id=>({id,name:people.find(p=>p.id===id)?.name??'',count:helped.filter(m=>m.bId===id).length,becameGiver:false,eventName:events.find(e=>e.id===helped.find(m=>m.bId===id)?.eventId)?.name??''})).sort((a,b)=>b.count-a.count);
  const rangeLabel=range==='all'?'All time':range==='night'?'First day':'First 30 days';
  return {
    scope:eventId??'organization',title:eventId?events[0]?.name??'Community':'Common Ground communities',range,rangeLabel,eventCount:events.length,
    start:Number.isFinite(start)?new Date(start).toISOString():'',end:new Date(end).toISOString(),anchor:new Date(anchor).toISOString(),dateEstimated:false,
    joined:joined.length,shared:shared.length,matched:matchedIds.size,accepted:acceptedIds.size,talking:talkingIds.size,gotHelp:helpedIds.size,
    matchesMade:approved.length,acceptedMatches:unlocked.length,
    summary:`${shared.length} residents have shared three Dreams and three Gives. ${unlocked.length} introductions have been welcomed by both people and ${talking.length} two-way conversations have started. ${helpedIds.size} ${helpedIds.size===1?'resident has':'residents have'} reported progress on a Dream.`,
    funnelTakeaway:'Each step counts people, not clicks. A suggestion, two yeses, a conversation and reported help are different moments.',
    supplyTakeaway:'See what residents want alongside what neighbors can offer. Small invitations can turn shared interests into a regular part of house life.',
    themeTakeaway:'These are the interests residents wrote about, from shared dinners and running partners to practical help at work.',
    activityTakeaway:`${threads.reduce((n,t)=>n+t.messages.filter(m=>inside(m.at)).length,0)} messages were exchanged in this period. Messages alone do not count as a dream helped.`,
    stages,dreamStatus:[{label:'Open',count:dreams.filter(d=>d.status==='open').length},{label:'Done',count:dreams.filter(d=>d.status==='done').length}],
    categories,dreams,gives,dreamThemes,giveThemes,
    activity:Array.from({length:8},(_,i)=>{const at=now-(7-i)*7*86400000;const within=(s:string)=>{const d=Date.parse(s);return d>=at&&d<at+7*86400000&&inside(s);};return {at:new Date(at).toISOString(),label:new Date(at).toLocaleDateString('en-US',{month:'short',day:'numeric'}),people:unique(members.filter(m=>within(m.joinedAt))).length,matches:matches.filter(m=>within(m.createdAt)).length,accepted:unlocked.filter(m=>within(colivingStories[m.id]?.acceptedAt??m.createdAt)).length,messages:threads.flatMap(t=>t.messages).filter(m=>within(m.at)).length};}),
    attention:[],connectors,
    stories:helped.slice(0,4).map(m=>({id:m.id,text:`A resident looking for help with ${people.find(p=>p.id===m.aId)?.theme} met a neighbor through an introduction and later reported progress. This is a fictional example of a resident-reported outcome.`,approved:true})),
  };
}
