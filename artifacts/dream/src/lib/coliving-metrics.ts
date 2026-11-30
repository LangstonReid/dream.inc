import type { StoreState } from './store';
import type { AnalyticsRange, AnalyticsPerson, AnalyticsText, CommunityMetrics } from './community-analytics';
import { colivingStories, colivingDetails, residentTopics } from '@/data/coliving';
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
        const status=checkin?.status??(achieved||side==='dream'&&helped.some(m=>m.aId===p.id&&m.eventId===e.id&&colivingStories[m.id]?.dreamIndex===i)?'done':'open');
        if(side==='dream'&&status==='done')helpedIds.add(p.id);
        out.push({id:`${e.id}:${p.id}:${side}:${i}`,personId:p.id,name:p.name,text,category:'community',eventId:e.id,status});
      });
    }
    return eventId?out:[...new Map(out.map(x=>[`${x.personId}:${x.text}`,x])).values()];
  };
  const dreams=texts('dream'),gives=texts('give');
  const themes=(side:'dream'|'give')=>{
    const rows=side==='dream'?dreams:gives;
    return Object.entries(residentTopics).map(([topic,label])=>{
      const examples=rows.filter(t=>{
        const i=Number(t.id.split(':').at(-1));
        return colivingDetails(t.personId)?.[side==='dream'?'dreams':'gives'][i]?.topic===topic;
      });
      return {label,count:examples.length,examples};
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
  const categories=Object.values(residentTopics).map(label=>{
    const wanted=dreamThemes.find(t=>t.label===label)?.count??0,offered=giveThemes.find(t=>t.label===label)?.count??0;
    return {key:label,label,wanted,offered,gap:wanted-offered};
  }).filter(t=>t.wanted||t.offered);
  const connectors=[...new Set(unlocked.map(m=>m.bId))].map(id=>({id,name:people.find(p=>p.id===id)?.name??'',count:unlocked.filter(m=>m.bId===id).length,becameGiver:false,eventName:events.find(e=>e.id===unlocked.find(m=>m.bId===id)?.eventId)?.name??''}))
    .sort((a,b)=>b.count-a.count||Number(!!colivingDetails(b.id)?.ambassador)-Number(!!colivingDetails(a.id)?.ambassador)||a.name.localeCompare(b.name)).slice(0,4);
  const attention=events.flatMap(e=>{
    const candidates=e.id==='e1'?['p010','p013']:e.id==='e2'?['p041','p047','p045']:['p065','p059'];
    return candidates.flatMap(id=>{
      const p=joined.find(p=>p.id===id);if(!p)return [];
      const waiting=approved.find(m=>m.eventId===e.id&&m.aId===id&&!colivingStories[m.id]?.consentA);
      if(acceptedIds.has(id)&&!waiting)return [];
      return [{id:`${e.id}-attention-${id}`,personId:id,name:p.name,eventId:e.id,eventName:e.name,
        reason:waiting?'Has not replied to an introduction':`Joined ${Math.floor((now-Date.parse(p.joinedAt))/86400000)} days ago, with no accepted introduction`,
        since:waiting?.createdAt??p.joinedAt,
        action:waiting?'Send a nudge' as const:'Find a match' as const,
        text:waiting?`Check whether ${p.name.split(' ')[0]} has seen the invitation. A personal hello can help.`:'Offer a small, specific first connection rather than another general invitation.'}];
    });
  });
  const outcomeStories=[
    {event:'e1',id:'cg-e1-maya-run',text:'A new arrival joined an easy early run after an introduction to a house ambassador. She reported that having someone waiting at the door helped her build a routine.'},
    {event:'e1',id:'cg-e1-commune',text:'A resident was putting off her commune appointment. A housemate sat with her to check the letter and documents. She later reported completing her registration.'},
    {event:'e2',id:'cg-e2-website',text:'A resident testing a repair business met a developer from another house. They agreed a small scope, built the first booking page and reported moving the project forward.'},
    {event:'e2',id:'cg-e2-market-lunch',text:'Two residents from different houses met for a market visit and stayed to cook lunch. One reported that a familiar weekly plan made Brussels feel less temporary.'},
    {event:'e3',id:'cg-e3-lisbon-climbing',text:'An alum in Lisbon wanted a regular activity outside work. Another introduced her to a beginner climbing group. She reported returning the following week on her own.'},
    {event:'e3',id:'cg-e3-berlin-supper',text:'Two former residents in Berlin met through an alumni introduction and started a shared supper. They reported that it made staying connected easier than another group chat.'},
  ].filter(s=>ids.has(s.event)&&helped.some(m=>m.id===s.id)).slice(0,2);
  const rangeLabel=range==='all'?'All time':range==='night'?'First day':'First 30 days';
  const careerOffers=categories.find(c=>c.label==='Career introductions')?.offered??0;
  return {
    scope:eventId??'organization',title:eventId?events[0]?.name??'Community':'Linden Houses communities',range,rangeLabel,eventCount:events.length,
    start:Number.isFinite(start)?new Date(start).toISOString():'',end:new Date(end).toISOString(),anchor:new Date(anchor).toISOString(),dateEstimated:false,
    joined:joined.length,shared:shared.length,matched:matchedIds.size,accepted:acceptedIds.size,talking:talkingIds.size,gotHelp:helpedIds.size,
    matchesMade:approved.length,acceptedMatches:unlocked.length,
    summary:`${shared.length} residents have shared three Dreams and three Gives. ${unlocked.length} introductions have been welcomed by both people and ${talking.length} two-way conversations have started. ${helpedIds.size} ${helpedIds.size===1?'resident has':'residents have'} reported progress on a Dream.`,
    funnelTakeaway:'Each step counts people, not clicks. A suggestion, two yeses, a conversation and reported help are different moments.',
    supplyTakeaway:`${categories.find(c=>c.label==='Career introductions')?.wanted??0} requests involve career introductions, compared with ${careerOffers} ${careerOffers===1?'offer':'offers'}. Language practice is easier to find. Bring an alumnus into a career conversation, and help neighbours discover the language partners already here.`,
    themeTakeaway:'These are the interests residents wrote about, from shared dinners and running partners to practical help at work.',
    activityTakeaway:`${threads.reduce((n,t)=>n+t.messages.filter(m=>inside(m.at)).length,0)} messages were exchanged in this period. Messages alone do not count as a dream helped.`,
    stages,dreamStatus:[{label:'Open',count:dreams.filter(d=>d.status==='open').length},{label:'Done',count:dreams.filter(d=>d.status==='done').length}],
    categories,dreams,gives,dreamThemes,giveThemes,
    activity:Array.from({length:8},(_,i)=>{const at=now-(7-i)*7*86400000;const within=(s:string)=>{const d=Date.parse(s);return d>=at&&d<at+7*86400000&&inside(s);};return {at:new Date(at).toISOString(),label:new Date(at).toLocaleDateString('en-US',{month:'short',day:'numeric'}),people:unique(members.filter(m=>within(m.joinedAt))).length,matches:matches.filter(m=>within(m.createdAt)).length,accepted:unlocked.filter(m=>within(colivingStories[m.id]?.acceptedAt??m.createdAt)).length,messages:threads.flatMap(t=>t.messages).filter(m=>within(m.at)).length};}),
    attention:attention.filter(a=>!state.analytics?.actions[a.id]||now-Date.parse(state.analytics.actions[a.id])>=7*86400000),connectors,
    stories:outcomeStories.map(s=>({id:s.id,text:state.analytics?.stories[s.id]?.text??s.text,approved:state.analytics?.stories[s.id]?.approved??true})),
  };
}
