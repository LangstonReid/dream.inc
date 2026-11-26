import type { DemoRole } from './demo-config';

export type GuideContext = {eventId?:string;token?:string;threadId?:string};
export type ColivingGuideStep = {
  id:string; title:string; sentence:string; target:string; route:string;
  action:'point'|'click'|'type'; text?:string; screen?:string; closing?:boolean;
  fallback?:string; resultTarget?:string; resultTitle?:string; resultSentence?:string;
  nextRoute?:string;
};
export type GuideQuestion = ColivingGuideStep & {question:string;related:[string,string]};
const at=(name:string)=>`[data-tour="${name}"]`;
const residentText="I arrived in Brussels three weeks ago and would love two neighbours to run with before work.";
const background="I am a junior consultant at Willow House. I can help with clear presentation slides, practise Mandarin over dinner and cook my grandmother's dumplings.";
export function colivingGuideSteps(role:DemoRole,c:GuideContext):ColivingGuideStep[]{
  const room=`/org/events/${c.eventId??'e1'}`;
  const steps:ColivingGuideStep[]=role==='organizer'?[
    {id:'join',screen:'org-new',title:'One link for your house',sentence:'Your join link welcomes residents without spreadsheets or individual invitations.',route:`${room}?tab=people`,target:at('guide-join-link'),action:'point'},
    {id:'people',screen:'org-people',title:'People, not a spreadsheet',sentence:'These residents have shared what they want and what they can offer each other.',route:`${room}?tab=people`,target:at('guide-people'),action:'point'},
    {id:'matches',screen:'org-matches',title:'Suggested introductions',sentence:'The community team reviews each suggestion before both residents choose whether they want to meet.',route:`${room}?tab=matches`,target:at('waiting-suggestion-accept'),fallback:at('guide-match-overview'),action:'click',resultTarget:at('guide-accepted-result'),resultTitle:'Accepted',resultSentence:'This introduction is accepted, and both residents still choose whether to meet.'},
    {id:'wanted',screen:'org-insights',title:'What residents want',sentence:'These hopes show where a shared dinner, useful introduction or new activity could make a difference.',route:`${room}?tab=analytics`,target:at('guide-wanted'),action:'point'},
    {id:'offered',screen:'org-insights',title:'Help already in the house',sentence:'Residents offer skills, time and local knowledge that could answer someone else’s hopes.',route:`${room}?tab=analytics`,target:at('guide-offered'),action:'point'},
    {id:'impact',screen:'org-impact',title:'Share what is changing',sentence:'A clear impact report helps your team see conversations, useful introductions and residents reporting help.',route:'/org/analytics',target:at('impact-export'),action:'point'},
    {id:'settings',screen:'org-settings',title:'Make the welcome yours',sentence:'Your community details and branding make every resident’s first visit feel familiar.',route:`${room}?tab=settings`,target:at('guide-community-name'),action:'point'},
    {id:'closing',title:'Try it with your house',sentence:'Start a free pilot with one house, with about a week to get ready.',route:`${room}?tab=settings`,target:'',action:'point',closing:true},
  ]:[
    {id:'invite',screen:'res-invite',title:'An invitation to belong',sentence:'Maya sees who lives here and how sharing her hopes can lead to useful introductions.',route:`/i/${c.token??'willow-house'}?welcome=1`,target:at('guide-invite'),action:'point'},
    {id:'dreams',screen:'res-dreams',title:'Her own words matter',sentence:'A few personal details help Maya describe the people and experiences she hopes to find.',route:`/onboard?e=${c.eventId??'e1'}&tour=dreams`,target:at('guide-dream-context'),action:'type',text:residentText,resultTitle:'A clearer picture',resultSentence:'Maya’s own words make her hopes more specific, while she stays in control of her profile.'},
    {id:'gives',screen:'res-gives',title:'Something useful to offer',sentence:'Maya’s background helps her describe the skills and small kindnesses she could offer another resident.',route:`/onboard?e=${c.eventId??'e1'}&tour=gives`,target:at('guide-background'),action:'type',text:background,resultTitle:'Her experience, in her words',resultSentence:'Her background stays here for her to review before choosing the things she wants to offer.'},
    {id:'intro',screen:'res-matches',title:'A reason to say hello',sentence:'Owen offers honest portfolio feedback, and Maya chooses whether she would like the introduction.',route:'/matches',target:at('guide-intro-yes'),fallback:at('guide-intro-result'),action:'click',resultTarget:at('guide-intro-result'),resultTitle:'Both people choose',resultSentence:'Once both people say yes, their contact details and a private conversation become available.'},
    {id:'conversation',screen:'res-messages',title:'Keep the conversation going',sentence:'Their private thread keeps the introduction close while they work out when to meet.',route:c.threadId?`/messages/${c.threadId}`:'/messages',target:at('guide-composer'),action:'point'},
    {id:'profile',screen:'res-profile',title:'A profile that grows',sentence:'Maya can change her Dreams and Gives as her life in the house changes.',route:'/profile',target:at('guide-profile-dreams'),action:'point'},
    {id:'closing',title:'Try it with your house',sentence:'Start a free pilot with one house, with about a week to get ready.',route:'/profile',target:'',action:'point',closing:true},
  ];
  return steps.map((s,i)=>({...s,nextRoute:steps[i+1]?.route}));
}
export function colivingGuideQuestions(role:DemoRole,c:GuideContext):GuideQuestion[]{
  const room=`/org/events/${c.eventId??'e1'}`;
  const q=(id:string,question:string,title:string,sentence:string,route:string,target:string,related:[string,string]):GuideQuestion=>
    ({id,question,title,sentence,route,target:at(target),action:'point',related});
  if(role==='organizer')return[
    q('join','How do residents join?','One welcoming link','Residents open this link to share their hopes and offers with the community.',`${room}?tab=people`,'guide-join-link',['new-house','people']),
    q('decide','Who decides which introductions go out?','Your team decides','Your team reviews suggestions, and both residents still choose whether they want to meet.',`${room}?tab=matches`,'guide-match-overview',['consent','needs']),
    q('needs','Where do I see what residents need?','Listen to what is missing','These hopes reveal the introductions, activities and everyday support residents are looking for.',`${room}?tab=analytics`,'guide-wanted',['offers','attention']),
    q('attention','Who needs attention this week?','A little attention helps','These residents may need a friendly welcome or a reminder about an unanswered introduction.',`${room}?tab=analytics`,'guide-attention',['people','contributors']),
    q('share','How do I share results with my team?','A story you can share','The impact report brings participation and reported help together without exposing private conversations.','/org/analytics','impact-export',['helped','needs']),
    q('new-house','How do I set up a new house?','A home for another house','A new community gets its own details and join link, while your team keeps one overview.','/org/events/new','guide-community-name',['join','brand']),
    q('people','Who has settled into the community?','Everyone in one place','Profiles show who has joined and what each resident hopes to find or can offer.',`${room}?tab=people`,'guide-people',['attention','decide']),
    q('offers','What can residents offer each other?','Help close to home','These offers reveal the skills, time and local knowledge already available within your community.',`${room}?tab=analytics`,'guide-offered',['needs','contributors']),
    q('contributors','Who helps bring people together?','People who make room','These contributors have welcomed introductions, including the house ambassadors who help new neighbours settle in.',`${room}?tab=analytics`,'guide-contributors',['helped','attention']),
    q('helped','How do we know people got help?','More than a busy chat','Reported help records residents saying a Dream moved forward, separately from introductions and conversations.',`${room}?tab=analytics`,'guide-impact-summary',['share','needs']),
    q('brand','Can we make the welcome feel like us?','Your familiar welcome','Community details and branding carry through the invitation and resident experience.',`${room}?tab=settings`,'guide-community-name',['new-house','join']),
    q('consent','Do residents choose whether to meet?','Both people have a say','Team approval creates an invitation, not an obligation for either resident to meet.',`${room}?tab=matches`,'guide-match-overview',['decide','people']),
  ].filter(x=>!['brand','consent'].includes(x.id)).map(x=>({...x,related:x.related.map(id=>id==='brand'?'share':id==='consent'?'join':id) as [string,string]}));
  return[
    q('wants','How do I say what I want?','Your own hopes','Guided questions help you find words for the experiences and people you want in your life.',`/onboard?e=${c.eventId??'e1'}&tour=dreams`,'guide-dream-context',['offers','change']),
    q('why','Why was I matched with this person?','A reason, not a guess','Each introduction connects something you want with something another person has offered.','/matches','guide-intro-reason',['yes','houses']),
    q('yes','What happens when I say yes?','You both choose','Contact details and a conversation open only after both people agree to the introduction.','/matches','guide-intro-result',['chat','privacy']),
    q('change','Can I change my Dreams later?','Room to change your mind','Your profile can grow as you settle in and discover what matters to you.','/profile','guide-profile-dreams',['offers','goal']),
    q('offers','What if I am not sure what to offer?','Small things count','Practical skills, local tips and a little time can be just what a neighbour needs.',`/onboard?e=${c.eventId??'e1'}&tour=gives`,'guide-background',['wants','profile-gives']),
    q('chat','Where can we keep talking?','A private conversation','Your thread keeps the introduction and your messages together after you both say yes.',c.threadId?`/messages/${c.threadId}`:'/messages','guide-composer',['yes','privacy']),
    q('houses','Can I meet people beyond my house?','Your neighbours, further afield','Maya’s introductions include another house and an alumnus, so useful connections can reach beyond her front door.','/matches','resident-matches',['why','change']),
    q('privacy','Who decides what I share?','Your choice comes first','You decide whether to accept an introduction and which details belong on your profile.','/profile','guide-profile-dreams',['yes','change']),
    q('goal','What is my main goal for?','Keep what matters in sight','Your main goal helps your Dreams stay aligned with what matters at this stage of life.','/profile','guide-main-goal',['change','wants']),
    q('profile-gives','Where can I update what I offer?','Offers that fit your life','Your Gives can change when you learn something new or have different time to share.','/profile','guide-profile-gives',['offers','change']),
  ];
}
