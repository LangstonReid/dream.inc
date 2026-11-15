import type { LocalAccount, Membership, Topic } from './attendee/types';
import { people } from '@/data/people';
import { events } from '@/data/events';
import { threads } from '@/data/threads';

/** Deliberately fictional data; never sent to the live capture service. */
export function demoAttendee(): LocalAccount {
  const me=people[0],now=new Date().toISOString();
  const names=me.name.split(' ');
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
