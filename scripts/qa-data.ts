// Fictional examples only. No real attendee text or contact information.
export const qaExamples=[
 ['investors','I need introductions to seed investors funding accessible education software.','I can introduce two education founders to seed investors who funded my last company.'],
 ['customers','I want three paid pilots with independent dental clinics for appointment reminders.','I manage a dental clinic network and can introduce founders to five practice owners.'],
 ['cofounder','I want a technical cofounder to build an accessible language-learning app.','I built two mobile products and can explore a technical cofounder commitment in education.'],
 ['hiring','I need a part-time product designer with accessibility experience for a nonprofit app.','I lead a design collective and can share this role with accessibility-focused designers.'],
 ['job','I want my first climate-tech data analyst role using Python and SQL.','I hire junior data analysts at a climate startup and can review one application each week.'],
 ['mentor','I need a mentor who has grown a bootstrapped consulting business to ten clients.','I grew a consulting practice to twelve clients and can mentor one founder monthly.'],
 ['feedback','I want feedback on a prototype that helps first-generation students find scholarships.','I have run twenty student usability interviews and can review a scholarship prototype.'],
 ['learning','I want to learn SQL well enough to build my first retention dashboard.','I teach SQL workshops and can offer a beginner two practical dashboard lessons.'],
 ['intro','I want an introduction to a museum educator to test an audio-guide concept.','I volunteer with three museum education teams and can make a relevant introduction.'],
 ['advice','I need advice on pricing a first fixed-scope web design engagement.','I have priced thirty design engagements and can walk a freelancer through a proposal.'],
 ['help','I need help translating a community food-pantry flyer into Spanish.','I am a bilingual volunteer and can translate one short community outreach flyer.'],
 ['partners','I want a neighborhood bookstore partner for a monthly student reading club.','I run a neighborhood bookstore and can discuss hosting a student reading group.'],
 ['collab','I want a photographer to collaborate on a documentary about urban gardens.','I photograph community gardens and can contribute one Saturday to a documentary project.'],
 ['space_tools','I need an affordable studio for a six-person ceramics workshop in Los Angeles.','I manage a Los Angeles art studio and can offer an unused Saturday workshop slot.'],
 ['stage','I want a chance to speak about accessible product design to early-career founders.','I organize a founder meetup and can offer a ten-minute accessibility talk slot.'],
 ['life','I want an experienced local running partner to help me finish my first 10K.','I have coached beginner runners through three 10K races and can share a training plan.'],
 ['impact','I want to recruit four volunteers for a weekend coastal cleanup.','I coordinate a student service club and can invite volunteers to a coastal cleanup.'],
] as const;
const first=['Avery','Jordan','Morgan','Riley','Sam','Taylor','Casey','Quinn','Alex','Jamie','Cameron','Skyler',
 'Rowan','Sage','Drew','Parker','Reese','Emerson','Finley','Hayden','River','Charlie','Dakota','Blair'];
const last=['Chen','Patel','Garcia','Okafor','Kim','Martinez','Singh','Nguyen','Brown','Wilson','Davis','Lopez',
 'Shah','Reed','Brooks','Park','Ali','Green','Evans','Wong','Baker','Diaz','Morgan','Ross'];
const counts=new Map<string,number>();
const topics=['scholarship access','accessible language learning','museum audio guides','adult literacy','student mentoring','community reading'];
function example(category:string,n:number){
 const v=n%6,k=v+2,topic=topics[v];
 const row:Record<string,{self:string;provider:string;who:string;dream:string;give:string}>={
  investors:{self:'education founder',provider:'angel investor',who:'education founder',
   dream:`I need an introduction to a seed investor to raise $${(v+1)*25},000 for ${topic} software.`,
   give:`I have backed ${k} education startups and can introduce one ${topic} founder to my seed fund network.`},
  customers:{self:'dental software founder',provider:'dental network manager',who:'dental software founder',
   dream:`I want ${k} dental clinics to buy a paid pilot of my ${['appointment reminder','patient feedback','intake form','follow-up scheduling','oral hygiene coaching','referral tracking'][v]} service.`,
   give:`I manage ${k+3} dental practices and can buy a pilot of a useful ${['appointment reminder','patient feedback','intake form','follow-up scheduling','oral hygiene coaching','referral tracking'][v]} product.`},
  cofounder:{self:'language learning founder',provider:'technical cofounder',who:'language learning founder',
   dream:`I want a technical cofounder to build ${['Spanish pronunciation practice','accessible vocabulary cards','bilingual family lessons','audio language games','beginner reading drills','sign language lessons'][v]}.`,
   give:`I built ${k} mobile learning apps and can commit to cofounding an accessible ${['Spanish practice','vocabulary','family learning','language game','reading','sign language'][v]} product.`},
  hiring:{self:'nonprofit founder',provider:'designer',who:'nonprofit founder',
   dream:`I want to hire a designer for ${k} days to make our nonprofit ${['donation form','volunteer portal','events page','resource library','member directory','enrollment form'][v]} accessible.`,
   give:`I am a freelance designer who improved ${k} nonprofit websites and can take a paid accessibility design contract for a ${['donation form','volunteer portal','events page','resource library','member directory','enrollment form'][v]}.`},
  job:{self:'beginner analyst',provider:'hiring manager',who:'beginner analyst',
   dream:`I want a junior data analyst job using ${['Python','SQL','Tableau','Power BI','pandas','Looker'][v]} at a climate organization.`,
   give:`I am a hiring manager recruiting a junior analyst for our climate team; I have hired ${k} analysts using ${['Python','SQL','Tableau','Power BI','pandas','Looker'][v]}.`},
  mentor:{self:'consulting founder',provider:'business mentor',who:'consulting founder',
   dream:`I need monthly mentoring from a consulting founder to reach ${k*3} paying ${['design','research','operations','data','accessibility','marketing'][v]} clients.`,
   give:`I grew a ${['design','research','operations','data','accessibility','marketing'][v]} consultancy to ${k*3+5} clients and can mentor a consulting founder monthly.`},
  feedback:{self:'student founder',provider:'usability tester',who:'student founder',
   dream:`I want a usability tester to review my ${topic} prototype with ${k} student participants.`,
   give:`I have run ${k*5} student usability tests and can review one ${topic} prototype this week.`},
  learning:{self:'student',provider:'sql instructor',who:'student',
   dream:`I want a SQL instructor to teach me one session on ${['joins','window functions','retention cohorts','query optimization','data cleaning','dashboard queries'][v]}.`,
   give:`I am a SQL instructor with ${k*10} workshop graduates and can teach one session on ${['joins','window functions','retention cohorts','query optimization','data cleaning','dashboard queries'][v]}.`},
  intro:{self:'education founder',provider:'museum educator',who:'education founder',
   dream:`I want an introduction to a museum educator to test an audio guide for ${['children','blind visitors','bilingual families','teenagers','older visitors','school groups'][v]}.`,
   give:`I am a museum educator working with ${k} museums and can introduce an audio-guide founder to a team serving ${['children','blind visitors','bilingual families','teenagers','older visitors','school groups'][v]}.`},
  advice:{self:'freelance designer',provider:'pricing advisor',who:'freelance designer',
   dream:`I want one call with a pricing advisor about a $${k},000 ${['website','brand identity','accessibility audit','product prototype','research study','design system'][v]} proposal.`,
   give:`I have priced ${k*8} design projects and can answer a freelancer's questions about a ${['website','brand identity','accessibility audit','product prototype','research study','design system'][v]} proposal on one call.`},
  help:{self:'food pantry coordinator',provider:'spanish translator',who:'food pantry coordinator',
   dream:`I need a Spanish translator to translate our ${['donation flyer','volunteer handbook','opening-hours poster','food safety card','family welcome sheet','pickup instructions'][v]}.`,
   give:`I am a bilingual Spanish translator with ${k*4} community translations and can translate one ${['donation flyer','volunteer handbook','opening-hours poster','food safety card','family welcome sheet','pickup instructions'][v]}.`},
  partners:{self:'reading club organizer',provider:'bookstore owner',who:'reading club organizer',
   dream:`I want a bookstore owner to partner on a monthly ${['poetry','young adult','bilingual','local history','science fiction','memoir'][v]} reading club for ${k*4} students.`,
   give:`I run a bookstore with ${k*4+10} seats and can partner with a student ${['poetry','young adult','bilingual','local history','science fiction','memoir'][v]} reading club.`},
  collab:{self:'documentary filmmaker',provider:'photographer',who:'documentary filmmaker',
   dream:`I want to partner with a photographer on a documentary about ${['urban gardens','seed libraries','rooftop farms','community composting','school gardens','neighborhood orchards'][v]}.`,
   give:`I am a photographer with ${k} published community documentaries and can partner on a film about ${['urban gardens','seed libraries','rooftop farms','community composting','school gardens','neighborhood orchards'][v]}.`},
  space_tools:{self:'ceramics instructor',provider:'studio manager',who:'ceramics instructor',
   dream:`I need access to a Los Angeles ceramics studio with ${k+3} seats for a ${['hand-building','wheel-throwing','glazing','beginner pottery','sculpture','kiln safety'][v]} workshop.`,
   give:`I manage a Los Angeles ceramics studio with ${k+5} seats and can offer a Saturday ${['hand-building','wheel-throwing','glazing','beginner pottery','sculpture','kiln safety'][v]} workshop slot.`},
  stage:{self:'accessibility specialist',provider:'event host',who:'accessibility specialist',
   dream:`I need a ${k+5}-minute stage slot to speak to founders about ${['screen readers','keyboard navigation','accessible forms','color contrast','inclusive research','accessible mobile apps'][v]}.`,
   give:`I host a founder event attended by ${k*20} people and can offer an accessibility speaker a ${k+8}-minute talk slot on ${['screen readers','keyboard navigation','accessible forms','color contrast','inclusive research','accessible mobile apps'][v]}.`},
  life:{self:'beginner runner',provider:'running coach',who:'beginner runner',
   dream:`I want regular meetings with a running coach to finish my first ${['5K','10K','trail 5K','charity 10K','road 5K','park 10K'][v]} in ${k+4} weeks.`,
   give:`I am a running coach who has trained ${k*4} beginners and can meet weekly with a runner training for a ${['5K','10K','trail 5K','charity 10K','road 5K','park 10K'][v]}.`},
  impact:{self:'coastal cleanup organizer',provider:'volunteer coordinator',who:'coastal cleanup organizer',
   dream:`I want to recruit ${k+2} student volunteers for a ${['beach cleanup','riverbank cleanup','dune restoration','plastic audit','pier cleanup','coastal trail cleanup'][v]}.`,
   give:`I coordinate ${k*5} student volunteers and can recruit a team for a ${['beach cleanup','riverbank cleanup','dune restoration','plastic audit','pier cleanup','coastal trail cleanup'][v]}.`},
 };
 const r=row[category];
 return {...r,helper:category==='investors'?'seed investor':r.provider};
}
export const qaPeople=first.map((name,i)=>({name,last:last[i],email:`member-${String(i+1).padStart(2,'0')}@qa.dream.inc`,
 entries:(['dream','give'] as const).flatMap(side=>Array.from({length:3},(_,j)=>{
  const category=qaExamples[(i+j*5+(side==='give'?3:0))%qaExamples.length][0];
  const key=`${side}:${category}`,n=counts.get(key)??0;counts.set(key,n+1);
  const r=example(category,n),text=side==='dream'?`I am a ${r.self}. ${r.dream}`:r.give;
  return {side,position:j+1,category,text,self:side==='dream'?r.self:'',
   who:side==='dream'?r.helper:r.who,proof:side==='give'?r.give:''};
 }))}));
