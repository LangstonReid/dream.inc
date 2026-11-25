import type { DreamEvent, Match, Person, Thread } from './types';

// Fictional, deterministic and browser-only. No addresses here can receive email.
export const COLIVING_NOW = Date.UTC(2026, 10, 24, 12);
const ago = (days: number) => new Date(COLIVING_NOW - days * 86400000).toISOString();
export const colivingEvents: DreamEvent[] = [
  { id:'e1',token:'willow-house',name:'Willow House',host:'Lena Hart',logoText:'WH',location:'Los Angeles · 18 residents',
    hostLine:'The person who makes this city feel like home might live down the hall.',
    dreamExamples:[{trying:'find two neighbors to run with before work',help:'someone who enjoys an easy morning pace'},{trying:'make friends over a shared dinner',help:'a housemate who would like to cook together'},{trying:'practice Spanish without feeling shy',help:'a neighbor who enjoys language exchange'}] },
  { id:'e2',token:'common-ground-city',name:'Common Ground · Los Angeles',host:'Lena Hart',logoText:'CG',location:'Los Angeles · Willow, Cedar and Juniper houses',
    hostLine:'Three houses, one city, and plenty of reasons to meet beyond your own kitchen.',
    dreamExamples:[{trying:'find a climbing partner from another house',help:'someone who enjoys beginner-friendly routes'},{trying:'meet a designer for my freelance project',help:'a neighbor with portfolio experience'},{trying:'plan a weekend trip with new friends',help:'people who want to explore together'}] },
  { id:'e3',token:'common-ground-alumni',name:'Common Ground · Alumni',host:'Lena Hart',logoText:'CA',location:'Los Angeles and abroad · 24 alumni',
    hostLine:'Moving out does not mean losing your people. Keep sharing what you know.',
    dreamExamples:[{trying:'meet alumni hiring for a first design role',help:'someone who will review my portfolio'},{trying:'settle into a new city abroad',help:'a former housemate with local tips'},{trying:'find a collaborator for a weekend project',help:'an alum who wants to build something small'}] },
].map(e => ({
  ...e, kind:'Residents community',accent:'#5B3FE3',dateLabel:'An ongoing community',strictness:60,
  attendeeLabel:'residents',giveCategories:['Intros','Advice','Skills','Space','Time'],active:true,createdAt:ago(70),startsAt:ago(60),
  welcomeHeadline:'Your people could be closer than you think.',
  welcomeBullets:['Share three things you would love to do or move forward.','Offer three small ways you could help a neighbor.','Choose which introductions feel right for you.'],
  givesIntro:'A useful offer can be as simple as a local tip, an hour of your time or a seat at dinner.',
})) as DreamEvent[];

const names = [
  'Maya Chen','Owen Brooks','Sofia Reyes','Arjun Patel','Nora Ellis','Leo Martin','Amara Okafor','Theo Park',
  'Ines Costa','Felix Ward','Zara Ali','Hugo Silva','Elena Rossi','Sam Rivera','Priya Shah','Miles Reed',
  'Ava Bennett','Kai Tanaka','Freya Lund','Adam Farah','Yara Salem','Ben Cooper','Clara Novak','Ravi Mehta',
  'Isla Grant','Mateo Cruz','Ruby Evans','Idris Bello','Lina Haddad','Max Fischer','Ana Duarte','Jonah Price',
  'Mei Lin','Luca Moretti','Dalia Hassan','Finn Walker','Esme Laurent','Nikhil Rao','Lola Garcia','Jasper Bell',
  'Leila Mansour','Eli Foster','Anika Das','Oscar James','Camila Torres','Noah Kim','Tessa Young','Malik Scott',
  'Iris Campbell','Rohan Sen','Alma Flores','Daniel Wu','Sana Ahmed','Oliver Dean','Lucia Vega','Ethan Hall',
  'Mina Sato','Gabriel Lima','Aisha Khan','Julian Stone','Nina Keller','Aaron Cole','Valeria Diaz','Isaac King',
  'Nadia Aziz','Louis Moreau','Simone Gray','Akira Mori','Paula Santos','Caleb West','Hana Lee','Andre Moss',
  'Sasha Volkov','Dina Youssef',
];
const places = ['Silver Lake','Echo Park','Los Feliz','Atwater Village','Highland Park','Eagle Rock','Koreatown'];
const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
// Matching stories pair a concrete request with a neighbor who explicitly offers it.
const interests = [
  ['running','Find two people for an easy run before work','Join a beginner-friendly weekend trail outing','Feel comfortable going to a local running group',
    'Lead an easy 5 km run','Share a beginner training plan over coffee','Introduce a neighbor to my welcoming running group'],
  ['language exchange','Practice conversational Spanish over dinner','Meet a patient partner for weekly language exchange','Order confidently at the neighborhood market',
    'Practice conversational Spanish with a beginner','Host a Spanish and English language exchange','Share my guide to ordering at the local market'],
  ['shared dinners','Cook a shared dinner with three new friends','Learn to make a comforting meal on a small budget','Join a regular house supper instead of eating alone',
    'Cook a vegetarian dinner for four housemates','Teach a simple one-pot meal in our kitchen','Host a bring-a-dish house supper'],
  ['climbing','Meet a patient beginner climbing partner','Try an indoor climbing session without going alone','Find someone to split a gym guest pass',
    'Belay a beginner at an indoor climbing session','Explain basic bouldering technique','Share a spare guest pass for a climbing session'],
  ['local tips','Get a short list of affordable neighborhood dinners','Explore a new neighborhood with someone who knows it','Find a quiet place to work outside my bedroom',
    'Share my tested list of affordable neighborhood dinners','Show a newcomer around my favorite local streets','Walk someone to three quiet places to work'],
  ['freelance clients','Meet someone who needs help with a small website','Find a first local client for my freelance work','Learn to price a small freelance project fairly',
    'Introduce a freelancer to a local shop needing a website','Review a first freelance proposal with practical feedback','Explain how I price a small website project'],
  ['design','Get kind feedback on my first design portfolio','Find a designer to talk through a small project','Improve the welcome page for my side project',
    'Review a beginner design portfolio','Sketch a clearer welcome page with a neighbor','Explain a simple way to test a design with friends'],
  ['career introductions','Meet someone hiring for an entry-level design role','Practice talking about my experience in an interview','Understand what a local hiring manager looks for',
    'Introduce a neighbor to a team hiring a junior designer','Run a friendly practice interview','Review a short job application before it is sent'],
  ['weekend trips','Find a small group for a nearby weekend train trip','Explore a coastal town without renting a car','Meet people who enjoy low-key day trips',
    'Plan a relaxed weekend train trip for four neighbors','Share my car-free coastal day-trip itinerary','Organize a small group visit to a nearby town'],
  ['cofounders','Meet a technical collaborator for a community side project','Find someone to build a small idea with on weekends','Talk honestly about sharing a project with a new partner',
    'Build a small community website with a weekend collaborator','Review the technical scope of a first side project','Share lessons from starting a project with a friend'],
  ['creative hobbies','Join a regular board game night with housemates','Learn a few guitar chords from a patient neighbor','Find someone to explore a local film night with',
    'Host a beginner-friendly board game evening','Teach three easy guitar chords','Organize a small group outing to a local film night'],
  ['settling in','Meet someone who remembers being new to the city','Find a neighbor to explore with on my first weekend','Get practical tips for settling into a shared house',
    'Welcome a new arrival with a neighborhood walk','Help a newcomer plan a relaxed first weekend','Share my practical checklist for settling into a shared house'],
];
export const colivingPeople: Person[] = names.slice(0,73).map((name,i) => {
  const group = interests[i % interests.length], place = places[Math.floor(i / interests.length)], day = days[i % 7];
  const dreams = group.slice(1,4).map(text => `${text} near ${place}.`);
  const gives = group.slice(4).map(text => `${text} near ${place} on ${day.toLowerCase()}s.`);
  const ambassador = [1,6,12,21,36,51,60].includes(i);
  return {
    id:`p${String(i).padStart(3,'0')}`,name,email:`${name.split(' ')[0].toLowerCase()}.p${String(i).padStart(3,'0')}@residents.example.invalid`,
    bio:`${ambassador?'House ambassador. ':''}${i>=50?'Former resident staying connected':i<18?'Willow House resident':'Cedar and Juniper resident'} who enjoys ${group[0]} and making newcomers feel welcome.`,
    trying:dreams[0],help:'A neighbor who can share time, experience or a useful introduction.',
    dream:dreams[0],dreamShort:dreams[0],dreamEntries:dreams,
    give:gives[0],giveShort:gives[0],giveEntries:gives,
    theme:group[0],giveCategory:i%12===7?'Intros':i%12===5?'Advice':'Time',
    eventIds:i<18?['e1','e2']:i<50?['e2']:['e3'],status:'network',joinedAt:ago(56-i%22),
  };
});

export interface ColivingStory {
  matchId: string; dreamIndex: number; giveIndex: number;
  consentA: boolean; consentB: boolean; helped: boolean; acceptedAt?: string;
}
export const colivingStories: Record<string, ColivingStory> = {};
export const colivingMatches: Match[] = [];
colivingPeople[0].eventIds.push('e3');
colivingPeople[0].dreamEntries![1]='Practice conversational Spanish over a shared dinner near Silver Lake.';
colivingPeople[0].dreamEntries![2]='Cook a shared dinner with three new friends near Silver Lake.';
const pairKeys=new Set<string>();
for (const event of colivingEvents) {
  const members = colivingPeople.filter(p=>p.eventIds.includes(event.id));
  members.forEach((a,i)=>{
    // A neighbor in the same interest group can offer the help the request names.
    const peers = members.filter(b=>b.id!==a.id && b.theme===a.theme);
    const b = peers[i%Math.max(1,peers.length)];
    if(!b)return;
    const pairKey=`${event.id}:${[a.id,b.id].sort().join(':')}`;
    if(pairKeys.has(pairKey))return;
    pairKeys.add(pairKey);
    const id=`cg-${event.id}-${a.id}`;
    const status:Match['status']=i===0?'accepted':i%5===0?'pending':i%11===0?'skipped':'accepted';
    const accepted=status==='accepted',unlocked=accepted&&(i===0||i%4!==0||i===12||i===24);
    const first=(p:Person)=>p.name.split(' ')[0];
    const reason=`${first(a)} wants help with ${a.theme}, and ${first(b)} can ${b.giveEntries![0].charAt(0).toLowerCase()+b.giveEntries![0].slice(1)}`;
    colivingMatches.push({id,eventId:event.id,aId:a.id,bId:b.id,score:78+i%18,reason,status,createdAt:ago(12-i%9),filled:false});
    colivingStories[id]={matchId:id,dreamIndex:0,giveIndex:0,consentA:unlocked,consentB:unlocked||accepted&&i%3===0,
      helped:unlocked&&(i%3===1||i===24),acceptedAt:accepted?ago(10-i%7):undefined};
  });
}
for(const eventId of ['e1','e2']){
  const m:Match={id:`cg-${eventId}-maya-language`,eventId,aId:'p000',bId:'p001',score:91,
    reason:'Maya wants to practice Spanish over dinner, and Owen offers a patient weekly language exchange.',
    status:'accepted',createdAt:ago(2),filled:false};
  colivingMatches.push(m);
  colivingStories[m.id]={matchId:m.id,dreamIndex:1,giveIndex:0,consentA:false,consentB:true,helped:false,acceptedAt:ago(1)};
}
// Maya belongs to the alumni pack as a recently moved-out house ambassador in this view.
// Keep her as the same account/person, and count her once in organization totals.
export const colivingThreads: Thread[] = colivingMatches.filter(m=>colivingStories[m.id].consentA&&colivingStories[m.id].consentB).map((m,i)=>{
  const a=colivingPeople.find(p=>p.id===m.aId)!,b=colivingPeople.find(p=>p.id===m.bId)!;
  const messages=[
    {id:`${m.id}-1`,from:'me' as const,text:`Hi ${b.name.split(' ')[0]}, I would love to take you up on this: ${b.giveEntries![0]}`,at:ago(5)},
    {id:`${m.id}-2`,from:'them' as const,text:`Absolutely, ${a.name.split(' ')[0]}. Let us meet in the shared kitchen first and make a plan.`,at:ago(4.9)},
    {id:`${m.id}-3`,from:'me' as const,text:'That sounds lovely. Saturday at ten works for me. I am glad we found each other here.',at:ago(4.8)},
  ];
  return {id:`cg-thread-${m.id}`,matchId:m.id,personId:b.id,unread:i%4===0,messages};
});
export const colivingOrganization = {name:'Common Ground · fictional community',owner:'Lena Hart',email:'lena@common-ground.example.invalid',initials:'CG'};
