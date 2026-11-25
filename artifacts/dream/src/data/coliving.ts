import type { DreamEvent, Match, Person, Thread } from './types';
import { willowResidents } from './coliving-willow';
import { cityResidents } from './coliving-city';
import { alumniResidents } from './coliving-alumni';
import { residentTopics } from './coliving-roster-types';
import { colivingConversations } from './coliving-conversations';

export const COLIVING_NOW = Date.UTC(2026, 10, 24, 12);
const ago = (days: number) => new Date(COLIVING_NOW - days * 86400000).toISOString();
export const colivingResidents = [...willowResidents, ...cityResidents, ...alumniResidents].map((r,i)=>({
  ...r,id:`p${String(i).padStart(3,'0')}`,
  dreams:r.dreams.map(([topic,text])=>({topic,text})),gives:r.gives.map(([topic,text])=>({topic,text})),
}));
export const colivingDetails = (id:string) => colivingResidents.find(p=>p.id===id);
export { residentTopics };

export const colivingEvents: DreamEvent[] = [
  {id:'e1',token:'willow-house',name:'Willow House',host:'Lena Hart',logoText:'WH',location:'Saint-Gilles, Brussels · 18 residents',
    hostLine:'New here? There is room at the table, and someone who remembers their first week.',
    dreamExamples:[{trying:'find people for an easy run before 8am',help:'a housemate who will meet me at the door'},{trying:'move from consulting into design',help:'someone willing to read my portfolio honestly'},{trying:'stop spending Sundays on my own',help:'a neighbour with a spare seat at dinner'}]},
  {id:'e2',token:'linden-brussels',name:'Linden Houses · Brussels',host:'Lena Hart',logoText:'LH',location:'Brussels · Willow, Cedar and Juniper houses',
    hostLine:'Your next friend, collaborator or climbing partner might live in the next house.',
    dreamExamples:[{trying:'find a climbing partner outside my own house',help:'someone happy to go slowly'},{trying:'find my first local freelance client',help:'a neighbour who knows a business needing my skills'},{trying:'take a train to Ghent with new friends',help:'a small group who would rather explore than rush'}]},
  {id:'e3',token:'linden-alumni',name:'Linden Alumni',host:'Lena Hart',logoText:'LA',location:'Brussels and beyond · 24 members',
    hostLine:'Leave the house, keep the people. Share a first job, a new city or a Sunday invitation.',
    dreamExamples:[{trying:'find a first design role',help:'an alum who hires junior designers'},{trying:'settle into another country',help:'someone who has already made that move'},{trying:'reconnect over a meal in Brussels',help:'a former housemate who is around next weekend'}]},
].map(e=>({...e,kind:'Residents community',accent:'#5B3FE3',dateLabel:'An ongoing community',strictness:60,attendeeLabel:'residents',
  giveCategories:['Intros','Advice','Skills','Space','Time'],active:true,createdAt:ago(70),startsAt:ago(60),
  welcomeHeadline:'Your people could be closer than you think.',
  welcomeBullets:['Share three things you would love to do or move forward.','Offer three small ways you could help a neighbour.','Choose which introductions feel right for you.'],
  givesIntro:'A local tip, a useful introduction or a seat at dinner can be a very good offer.',
})) as DreamEvent[];

export const colivingPeople: Person[] = colivingResidents.map((r,i)=>({
  id:r.id,name:r.name,email:`resident.${i}@residents.example.invalid`,bio:r.bio,
  trying:r.dreams[0].text,help:r.dreams[0].text,dream:r.dreams[0].text,dreamShort:r.dreams[0].text,dreamEntries:r.dreams.map(x=>x.text),
  give:r.gives[0].text,giveShort:r.gives[0].text,giveEntries:r.gives.map(x=>x.text),theme:residentTopics[r.dreams[0].topic],giveCategory:'Time',
  eventIds:i===0?['e1','e2','e3']:i<18?['e1','e2']:i<50?['e2']:['e3'],status:'network',
  joinedAt:ago(i===0?21:i===10?16:i===41?15:i===20?21:56-i%22),
}));
export interface ColivingStory {
  matchId:string; dreamIndex:number; giveIndex:number; consentA:boolean; consentB:boolean;
  helped:boolean; acceptedAt?:string; conversation?:[string,string,string];
}
interface Connection {
  id:string; eventId:string; a:number; b:number; dream:number; give:number; reason:string;
  state:'talking'|'helped'|'waiting'|'suggested'|'skipped'; conversation?:[string,string,string];
}
const c=(id:string,eventId:string,a:number,b:number,dream:number,give:number,reason:string,state:Connection['state'],conversation?:Connection['conversation']):Connection=>
  ({id,eventId,a,b,dream,give,reason,state,conversation});
// These are explicit, authored relationships. Counts below are read from this graph.
const connections:Connection[]=[
  c('maya-run','e1',0,6,0,0,'Maya wants company for an early run. Amara already runs a gentle loop before work.','helped',
    ["Hi Amara, could I join your Thursday run? I'm slow and still learning the route.","Of course. I'll wait by the front door at 6:55. We can walk the first bit.","Perfect. I went twice last week and finally feel like I have a morning routine here."]),
  c('maya-portfolio','e1',0,1,1,0,'Maya is moving into product design. Owen will give her portfolio an honest review.','waiting'),
  c('maya-dinner','e1',0,2,2,0,'Maya misses having people around for Sunday dinner. Sofia keeps a seat open at her table.','talking',
    ["Is the Sunday dinner invitation still open? I can bring something.","Always. We're eating at seven. Bring yourself, or fruit if you feel like it.","Thank you for last Sunday. It was the first evening here that felt like home."]),
  c('commune','e1',4,1,0,1,'Nora is nervous about her commune appointment. Owen has done the paperwork and can sit with her.','helped',
    ["Could we look at my commune checklist together? I think one document is missing.","Yes, bring the letter downstairs after dinner. We'll go through it slowly.","All registered this morning. Having someone explain that letter made such a difference."]),
  c('climb','e1',12,5,2,2,'Elena wants to try bouldering without going alone. Leo is looking for a patient climbing partner.','helped',
    ["Leo, would a total beginner be welcome at your next session?","Absolutely. Tuesday at seven? I'll explain the shoes and the easy routes.","I made it to the top of one! Thank you for being so patient."]),
  c('games','e1',3,17,0,0,'Arjun wants a friendly board game evening. Kai hosts a Wednesday table and explains the rules.','helped',
    ["Can I join Wednesday? I promise enthusiasm, not skill.","That's the right qualification. Come down at eight and I'll explain the first round.","That was brilliant. I know five more people in the house now."]),
  c('owen-dinner','e1',1,2,1,0,"Owen wants to join someone else's plans for a change. Sofia has a place for him at Sunday dinner.",'helped'),
  c('dinner-host','e1',6,2,1,0,'Amara would like to co-host rather than organise alone. Sofia already makes Sunday dinner for the house.','waiting'),
  c('new-arrival','e1',10,6,0,1,'Zara is still finding her feet. Amara can offer a first walk and a practical welcome.','suggested'),
  c('film-club','e1',13,4,1,0,'Sam wants to restart a film club. Nora has a projector and a Friday shortlist ready.','waiting'),
  c('beginner-run','e1',8,6,1,0,'Ines wants an easy running start. Amara keeps her morning loop conversational.','suggested'),
  c('maya-cedar','e2',0,26,1,0,'Maya is changing careers into design. Ruby at Cedar has made that move and will review her portfolio.','talking',
    ["Hi Ruby, Owen mentioned you also started in consulting. Could I ask how you changed careers?","Yes, I remember feeling quite stuck. Send me two projects and we can talk on Sunday.","Sent. It is good to talk to someone who has actually done this."]),
  c('web-client','e2',15,30,0,0,'Miles needs natural photographs of his furniture. Ana is looking for makers to photograph.','helped'),
  c('bike-leaflet','e2',9,31,0,0,'Felix needs a simple website for his repair business. Jonah can help build a small web project.','helped'),
  c('ghent','e2',7,49,2,2,'Theo wants a relaxed train trip. Rohan has a low-cost Ghent day out ready to organise.','helped'),
  c('french','e2',19,28,2,0,'Adam needs French for work. Lina offers real conversations without grammar drills.','helped'),
  c('plant','e2',28,24,1,2,'Lina wants quiet company on a walk. Isla can lead a slow route through Bois de la Cambre.','talking'),
  c('website','e2',49,31,0,0,'Rohan needs a developer for a repair booking website. Jonah can help build a small web project.','helped'),
  c('beginner-climbing','e2',32,33,0,0,'Mei misses her climbing group. Luca can belay someone getting started in a new gym.','helped'),
  c('first-workshop','e2',37,26,0,2,'Nikhil wants a designer to challenge his learning app. Ruby can test a rough design with real people.','helped'),
  c('storyboard','e2',25,42,0,0,'Mateo is shaping a documentary story. Anika can turn a rough idea into a clear storyboard.','talking'),
  c('running-juniper','e2',36,47,2,0,'Esme wants a forgiving first run. Malik offers walking breaks and an easy park session.','helped'),
  c('ines-run','e2',8,6,1,0,'Ines wants a gentle running start. Amara can meet her at the door before an easy park loop.','helped'),
  c('isla-run','e2',24,6,1,0,'Isla wants a conversational 5 km rather than a race. Amara keeps her morning route easy.','helped'),
  c('esme-early','e2',36,6,2,0,'Esme wants running to feel less intimidating. Amara is happy to walk the first part together.','talking'),
  c('sam-portfolio','e2',13,1,0,0,'Sam wants a portfolio review before approaching local studios. Owen can give specific feedback over an hour.','talking'),
  c('dalia-commune','e2',34,1,1,1,'Dalia is confused about the communes. Owen has worked through registration and can explain the practical steps.','helped'),
  c('guitar','e2',44,3,2,2,'Camila would like to learn guitar. Arjun has a guitar in the lounge and can teach four chords.','helped'),
  c('train-trip','e2',17,49,2,2,'Kai wants a weekend without his laptop. Rohan has a low-cost Ghent day trip ready to organise.','talking'),
  c('city-welcome','e2',20,1,0,1,'Yara wants help with registration. Owen can sit beside her while she checks the commune paperwork.','helped'),
  c('film-outing','e2',12,46,0,2,'Elena wants a museum companion. Tessa enjoys organising small visits to free exhibitions.','talking'),
  c('market-lunch','e2',48,30,1,2,'Iris wants company at the market. Ana knows the Marolles stalls and enjoys a slow visit.','helped'),
  c('quiet-reading','e2',40,7,2,0,'Leila wants a gentle creative afternoon. Theo can show her how to bind a small notebook.','talking'),
  c('new-juniper','e2',41,6,0,1,'Eli has just arrived and wants a first invitation. Amara makes time for a newcomer walk.','suggested'),
  c('cooking-group','e2',47,2,2,0,'Malik wants a cooking group. Sofia makes dinner for eight and welcomes another pair of hands.','waiting'),
  c('first-job','e2',46,21,0,0,'Tessa wants an editor to notice her work. Ben can help her introduction sound clear and personal.','suggested'),
  c('climbing-partner','e2',45,5,1,2,'Noah wants a regular climbing partner. Leo is also tired of arriving at the gym alone.','waiting'),
  c('maya-alumni','e3',0,52,1,0,'Maya wants a first product design role. Sana, a Willow alum in Paris, hires junior designers and reads portfolios.','talking',
    ["Hi Sana, I'm living at Willow now and trying to change careers into product design.","Lovely to meet another Willow person. Send two projects, even if they aren't finished yet.","Thank you. I've sent them and added the questions I keep getting stuck on."]),
  c('junior-research','e3',50,64,0,0,'Alma wants to meet another research lead. Nadia can introduce her to a colleague supervising research placements.','helped'),
  c('accessible-streets','e3',59,67,2,1,'Julian wants feedback on a road safety proposal. Akira can help refine the research questions.','suggested'),
  c('lisbon-climbing','e3',54,68,1,1,'Lucia wants company in Lisbon. Paula can introduce her to a welcoming climbing group.','helped'),
  c('first-policy-job','e3',55,58,0,0,'Ethan wants to compare public-health policy work. Aisha hires analysts and can talk through her team.','helped'),
  c('paid-photo-work','e3',57,69,0,1,'Gabriel needs natural photographs for his restaurant. Caleb can introduce him to the maker photographers he works with.','suggested'),
  c('berlin-supper','e3',70,55,1,1,'Hana wants a Berlin alumni supper. Ethan is hoping to start a regular dinner too.','helped'),
  c('paris-walk','e3',58,71,1,1,'Aisha would like company in Paris. Andre can show a newcomer his side of the city.','helped'),
  c('new-manager','e3',68,51,0,2,'Paula wants an honest conversation about managing a team. Daniel offers to share his first-time management mistakes.','helped'),
  c('brussels-return','e3',72,52,0,2,'Sasha misses the Willow dinner table. Sana is planning a return and would like to reconnect too.','helped'),
  c('utrecht-diagram','e3',67,56,2,1,'Akira needs a clear research diagram. Mina can help explain a design without unnecessary polish.','talking'),
  c('lille-film','e3',65,60,1,1,'Louis is looking for a film companion. Nina would welcome a quiet alumni evening with a story to discuss.','waiting'),
];
// Keep every suggested exchange grounded in the exact request and offer shown.
// Connections outside the same community are never included in a team's counts.
export const colivingStories:Record<string,ColivingStory>={};
export const colivingMatches:Match[]=connections.map((x,i)=>{
  const id=`cg-${x.eventId}-${x.id}`;
  const accepted=x.state!=='suggested'&&x.state!=='skipped';
  const unlocked=x.state==='talking'||x.state==='helped';
  colivingStories[id]={matchId:id,dreamIndex:x.dream,giveIndex:x.give,consentA:unlocked,consentB:unlocked||x.state==='waiting',
    helped:x.state==='helped',acceptedAt:accepted?ago(9-i%6):undefined,conversation:x.conversation??colivingConversations[x.id]};
  return {id,eventId:x.eventId,aId:colivingPeople[x.a].id,bId:colivingPeople[x.b].id,score:94-i%17,reason:x.reason,
    status:x.state==='skipped'?'skipped':accepted?'accepted':'pending',createdAt:ago(12-i%8),filled:false};
});
export const colivingThreads:Thread[]=colivingMatches.filter(m=>colivingStories[m.id].consentA&&colivingStories[m.id].consentB).map((m,i)=>{
  const words=colivingStories[m.id].conversation;
  if(!words)throw new Error(`Missing fictional conversation for ${m.id}`);
  return {id:`cg-thread-${m.id}`,matchId:m.id,personId:m.bId,unread:i===0,messages:words.map((text,j)=>({
    id:`${m.id}-${j}`,from:j===1?'them' as const:'me' as const,text,at:ago(5-j/10),
  }))};
});
export const colivingOrganization={name:'Linden Houses',owner:'Lena Hart',email:'team@example.com',initials:'LH'};
