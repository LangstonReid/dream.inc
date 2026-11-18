// SECOND, UNSEEDED fictional fixture. Importing this module performs no I/O,
// spends nothing, creates no accounts and never changes the original QA data.
export const founderDinnerCategories=['investors','customers','hiring','feedback','intro','advice'] as const;
type Category=typeof founderDinnerCategories[number];
interface Identity {name:string;last:string;company:string}
interface Circle {
  key:string;sector:string;buyers:string;investor:string;specialist:string;network:string;
  founders:[Identity&{product:string},Identity&{product:string}];
  operators:[Identity,Identity];
}
const circles:Circle[]=[
  {key:'dental',sector:'dental operations software',buyers:'independent dental practice managers',
    investor:'healthcare operator angel',specialist:'full-stack product engineer',network:'a regional group of six dental practices',
    founders:[{name:'Maya',last:'Shah',company:'ClinicCurrent',product:'appointment reminders that reduce dental no-shows'},
      {name:'Leo',last:'Bennett',company:'LedgerCare',product:'billing follow-up for small dental practices'}],
    operators:[{name:'Iris',last:'Chen',company:'Harbor Dental Operations'},{name:'Theo',last:'Nguyen',company:'PracticeWorks Angels'}]},
  {key:'energy',sector:'commercial building energy software',buyers:'commercial building facilities managers',
    investor:'climate software operator angel',specialist:'data integration engineer',network:'a network of twelve commercial building operators',
    founders:[{name:'Amara',last:'Okafor',company:'MeterLane',product:'electricity anomaly alerts for small commercial buildings'},
      {name:'Felix',last:'Romero',company:'RetrofitDesk',product:'payback estimates for commercial HVAC upgrades'}],
    operators:[{name:'Nina',last:'Patel',company:'Building Climate Partners'},{name:'Owen',last:'Hart',company:'Facilities Operator Angels'}]},
  {key:'training',sector:'adult workforce training software',buyers:'adult training program directors',
    investor:'education software operator angel',specialist:'learning-product designer',network:'a coalition of eight adult workforce training providers',
    founders:[{name:'Priya',last:'Rao',company:'SkillBridge Studio',product:'skills assessments for adults entering healthcare support jobs'},
      {name:'Mateo',last:'Silva',company:'CoachLoop',product:'mentor scheduling for adult apprenticeship programs'}],
    operators:[{name:'Zara',last:'Ali',company:'Workforce Learning Network'},{name:'Hugo',last:'Martin',company:'Learning Operator Capital'}]},
  {key:'logistics',sector:'warehouse operations software',buyers:'regional warehouse operations managers',
    investor:'logistics software operator angel',specialist:'backend integration engineer',network:'an association of ten independent warehouse operators',
    founders:[{name:'Elena',last:'Petrova',company:'DockClock',product:'loading-dock appointment scheduling for regional warehouses'},
      {name:'Ravi',last:'Mehta',company:'PickPath',product:'exception tracking for warehouse picking teams'}],
    operators:[{name:'Lena',last:'Fischer',company:'Regional Warehouse Partners'},{name:'Isaac',last:'Cole',company:'Supply Chain Operator Angels'}]},
  {key:'retail',sector:'independent retail inventory software',buyers:'independent retail store owners',
    investor:'retail software operator angel',specialist:'commerce integration engineer',network:'a buying group of fourteen independent retail stores',
    founders:[{name:'Talia',last:'Green',company:'StockHarbor',product:'reorder suggestions for independent home-goods stores'},
      {name:'Andre',last:'Costa',company:'ShelfSignal',product:'slow-moving inventory reports for independent shops'}],
    operators:[{name:'Cora',last:'Lewis',company:'Neighborhood Retail Collective'},{name:'Yusuf',last:'Khan',company:'Merchant Operator Angels'}]},
  {key:'nonprofit',sector:'nonprofit fundraising software',buyers:'small nonprofit development directors',
    investor:'mission-driven software operator angel',specialist:'accessible web product designer',network:'a coalition of nine small community nonprofits',
    founders:[{name:'Sofia',last:'Moretti',company:'DonorTrail',product:'donor follow-up reminders for small nonprofit teams'},
      {name:'Ethan',last:'Park',company:'GrantTable',product:'grant deadline coordination for community nonprofits'}],
    operators:[{name:'Imani',last:'Brooks',company:'Community Development Partners'},{name:'Victor',last:'Tran',company:'Mission Operator Capital'}]},
];
export interface FounderDinnerEntry {
  side:'dream'|'give';position:number;category:Category;text:string;self:string;who:string;proof:string;
}
export interface FounderDinnerPerson extends Identity {
  email:string;circle:string;role:string;entries:FounderDinnerEntry[];
}
const remote='A remote follow-up call works for me.';
function entries(side:'dream'|'give',self:string,items:Array<[Category,string,string]>):FounderDinnerEntry[]{
  return items.map(([category,text,who],i)=>{
    const accepted=`${text} ${remote}`;
    return {side,position:i+1,category,text:accepted,self:side==='dream'?self:'',who,proof:side==='give'?text:''};
  });
}
export const founderDinnerPeople:FounderDinnerPerson[]=circles.flatMap((c,circleIndex)=>{
  const founders=c.founders.map((p,i)=>{
    const role=`founder of ${p.company}`;
    return {...p,circle:c.key,role,email:`founder-dinner-${circleIndex*4+i+1}@qa.dream.invalid`,
      entries:[
        ...entries('dream',role,[
          ['investors',`I founded ${p.company}, building ${p.product}. I am raising a $${250+i*100},000 seed round and want to meet two ${c.investor}s considering $25,000 to $100,000 checks.`,c.investor],
          ['customers',`I founded ${p.company}, building ${p.product}. I want one paid six-week pilot with ${c.buyers}; the proposed fee is $${400+i*200} per month, using a sandbox before any production data.`,c.buyers],
          ['hiring',`I lead ${p.company} and want to hire a ${c.specialist} for two days a week over eight weeks to deliver our next customer integration. This is a paid contract with a $12,000 budget.`,c.specialist],
        ]),
        ...entries('give','',[
          ['feedback',`I founded ${p.company} and have tested onboarding with ${12+i*5} B2B users. I can review another founder's or operator angel's onboarding or diligence-portal prototype and send five concrete usability observations this week.`, 'B2B founder or operator angel'],
          ['intro',`Through building ${p.company}, I know four ${c.buyers} who have agreed to consider relevant introductions. I can make one opt-in introduction for a ${c.sector} founder or operator seeking buyer discovery, not a guaranteed sale.`,`${c.sector} founder or operator`],
          ['advice',`At ${p.company}, I have negotiated ${4+i*2} paid ${c.sector} pilots. I can offer one 30-minute call to a founder or portfolio advisor about first-pilot pricing, ROI evidence and procurement steps.`, 'founder or portfolio advisor'],
        ]),
      ]};
  });
  const operators=c.operators.map((p,i)=>{
    const role=`former founder and ${c.investor}`;
    return {...p,circle:c.key,role,email:`founder-dinner-${circleIndex*4+i+3}@qa.dream.invalid`,
      entries:[
        ...entries('dream',role,[
          ['feedback',`I am a ${role} at ${p.company}. I am testing an onboarding and due-diligence portal for ${c.sector} founders and want two B2B founders to review the 10-minute prototype for confusing steps.`, 'B2B founder'],
          ['intro',`I am a ${role} at ${p.company}. I want an opt-in introduction to two ${c.buyers} to understand their software procurement process before advising our next portfolio company.`,c.buyers],
          ['advice',`I am a ${role} advising a ${c.sector} portfolio founder. I want one practical call with an experienced B2B founder about pricing a first paid pilot and demonstrating buyer ROI.`, 'experienced B2B founder'],
        ]),
        ...entries('give','',[
          ['investors',`I am a ${c.investor} at ${p.company}, with ${5+i*3} prior early-stage software investments. I can evaluate ${c.sector} founders raising a seed round for a personal $${i?75:50},000 check; I make my own investment decisions after diligence.`,`${c.sector} founder`],
          ['customers',`Alongside angel investing at ${p.company}, I advise ${c.network} and have delegated authority over a $1,000 monthly software pilot budget. I can sponsor one six-week ${c.sector} pilot after a sandbox demonstration and buyer approval.`,`${c.sector} founder`],
          ['hiring',`I previously built a ${c.sector} team and placed three contract specialists last year. Two ${c.specialist}s in my network have agreed to consider paid eight-week contracts; I can make an opt-in hiring introduction this month.`,`${c.sector} founder`],
        ]),
      ]};
  });
  return [...founders,...operators];
});

// Human-authored coverage INTENT for offline fixture review, not scored output,
// classifier labels or a promise of a match. Witnesses always have another ID.
export const founderDinnerCoverage=founderDinnerPeople.flatMap((p,index)=>{
  const base=Math.floor(index/4)*4,isFounder=index%4<2;
  return p.entries.filter(e=>e.side==='dream').map(dream=>{
    const witnessIndex=isFounder?base+(dream.category==='hiring'?3:2):base+(dream.category==='intro'?0:1);
    const witness=founderDinnerPeople[witnessIndex];
    const give=witness.entries.find(e=>e.side==='give'&&e.category===dream.category)!;
    return {dreamPerson:p.email,dreamPosition:dream.position,category:dream.category,
      givePerson:witness.email,givePosition:give.position,
      rationale:`Same ${p.circle} buyer ecosystem and an explicit ${dream.category} offer; review exact constraints before any future scoring.`};
  });
});
export const founderDinnerFixture={
  key:'founder-dinner-v1',name:'Founder dinner QA',status:'unseeded' as const,venueCity:'Los Angeles',
  description:'24 fictional founders and former-founder operator angels; six overlapping B2B ecosystems. No account, event, scope, entry, label or score is created by importing this fixture.',
  categories:founderDinnerCategories,people:founderDinnerPeople,coverageIntent:founderDinnerCoverage,
};
