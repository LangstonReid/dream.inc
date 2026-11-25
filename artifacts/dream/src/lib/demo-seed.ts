import type { LocalAccount, Membership, Topic } from './attendee/types';
import { people } from '@/data/people';
import { events } from '@/data/events';
import { threads } from '@/data/threads';
import { colivingDemo } from './runtime-mode';
import { colivingMatches, colivingStories } from '@/data/coliving';

/** Deliberately fictional data; never sent to the live capture service. */
export function demoAttendee(): LocalAccount {
  const me=people[0],now=new Date().toISOString();
  const names=me.name.split(' ');
  if(colivingDemo){
    const myThreads=threads.filter(t=>{const m=colivingMatches.find(x=>x.id===t.matchId);return m?.aId===me.id||m?.bId===me.id;});
    const memberships:Membership[]=events.filter(e=>me.eventIds.includes(e.id)).map(event=>({
      eventId:event.id,completedAt:me.joinedAt,mode:'typed',
      profile:{northStar:'Feel at home in this city and help my neighbours feel at home too.',
        dreams:me.dreamEntries!.map((text,i)=>({id:`${event.id}-${me.id}-d${i}`,text,category:'community',source:'user_added'})),
        gives:me.giveEntries!.map((text,i)=>({id:`${event.id}-${me.id}-g${i}`,text,category:'community',source:'user_added'})),
        givesStatus:'ready',givesBannerSeen:true,linkedin:'',resume:null,
        links:{instagram:'',website:'',youtube:''},visibility:{linkedin:false,instagram:false,website:false,youtube:false},raw:{mode:'typed'},updatedAt:me.joinedAt},
      dismissed:[],dismissedTopics:[],
      accepted:Object.fromEntries(myThreads.filter(t=>colivingMatches.find(m=>m.id===t.matchId)?.eventId===event.id)
        .map(t=>{const m=colivingMatches.find(m=>m.id===t.matchId)!;return [m.aId===me.id?m.bId:m.aId,t.id];})),
      outcomes:colivingMatches.filter(m=>m.eventId===event.id&&m.bId===me.id&&colivingStories[m.id].helped).map(m=>({
        kind:'helped-other' as const,personId:m.aId,dreamText:people.find(p=>p.id===m.aId)!.dream,at:now,
      })),
    }));
    return {id:'demo-attendee',firstName:names[0],lastName:names.slice(1).join(' '),email:'maya@example.com',
      method:'email',googleConnected:false,createdAt:now,notify:{newMatch:true,newMessage:true},memberships,
      activeEventId:'e1',threadIds:myThreads.map(t=>t.id)};
  }
  const dreams=[
    {text:me.trying,category:'customers' as Topic},
    {text:'Meet founders and investors who can help me raise a seed round.',category:'funding' as Topic},
    {text:'Find a product designer to help launch a useful new service.',category:'product' as Topic},
  ].map((item,i)=>({...item,id:`demo-dream-${i}`,source:'user_added' as const}));
  const gives=[
    {text:me.give,category:'skills' as Topic},
    {text:'Introduce founders to customers and partners in my professional network.',category:'network' as Topic},
    {text:'Review pitch decks and share lessons from launching an early-stage business.',category:'funding' as Topic},
  ].map((item,i)=>({...item,id:`demo-give-${i}`,source:'user_added' as const}));
  const memberships:Membership[]=events.map((event,index)=>({
    eventId:event.id,completedAt:now,mode:'typed',
    profile:{northStar:'Build a meaningful business while helping other people build theirs.',dreams,gives,
      givesStatus:'ready',givesBannerSeen:true,linkedin:'',resume:null,
      links:{instagram:'',website:'',youtube:''},visibility:{linkedin:false,instagram:false,website:false,youtube:false},
      raw:{mode:'typed'},updatedAt:now},
    dismissed:[],dismissedTopics:[],
    accepted:index===0?Object.fromEntries(threads.slice(0,4).map(thread=>[thread.personId,thread.id])):{},
    outcomes:index===0?threads.slice(0,3).map(thread=>({kind:'helped-other' as const,personId:thread.personId,dreamText:people.find(person=>person.id===thread.personId)?.dream??'Make a useful professional connection',at:now})):[],
  }));
  return {id:'demo-attendee',firstName:names[0],lastName:names.slice(1).join(' '),email:'attendee@example.invalid',
    method:'email',googleConnected:false,createdAt:now,notify:{newMatch:true,newMessage:true},
    memberships,activeEventId:events[0].id,threadIds:threads.slice(0,4).map(thread=>thread.id)};
}
