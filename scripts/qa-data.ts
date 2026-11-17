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
export const qaPeople=first.map((name,i)=>({name,last:last[i],email:`member-${String(i+1).padStart(2,'0')}@qa.dream.inc`,
 entries:(['dream','give'] as const).flatMap(side=>Array.from({length:3},(_,j)=>{
   const [category,dream,give]=qaExamples[(i+j*5)%qaExamples.length];
   return {side,position:j+1,category,text:side==='dream'?dream:give};
 }))}));
