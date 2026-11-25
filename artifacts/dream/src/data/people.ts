import { colivingDemo } from '@/lib/runtime-mode';
import { colivingPeople } from './coliving';
import type { GiveCategory, Person, PersonStatus } from './types';
import { mulberry32, NOW } from './rng';

// [bio, trying, help, theme, short]
type Goal = [string, string, string, string, string];
// [text, category, short]
type Give = [string, GiveCategory, string];

const goals: Goal[] = [
  ['Building a scheduling tool for dental offices.', 'get my first 10 paying customers for a scheduling tool for dental offices', "an intro to anyone who runs a practice, because I don't know a single person in dental", 'First customers', 'finding dental office customers'],
  ['Pastry chef opening a second bakery in Providence.', 'sign a lease for a second bakery before my current one outgrows its oven', 'talking to someone who has negotiated a retail lease in Rhode Island', 'Real estate', 'negotiating a second retail lease'],
  ['Former teacher, now building a reading app for kids with dyslexia.', 'get our reading app into five school districts this fall', 'a curriculum director who will tell me honestly why they would say no', 'First customers', 'getting into school districts'],
  ['Climate hardware founder, second time around.', 'raise a $2M seed for a heat pump retrofit company', 'a warm intro to two climate funds that write first checks', 'Fundraising', 'raising a climate hardware seed'],
  ['Product designer leaving a big tech job.', 'move from big tech design into a founding designer role at an early startup', 'coffee with a founder who has hired a first designer and can tell me what they looked for', 'Career change', 'landing a founding designer role'],
  ['Runs a ceramics studio and teaches wheel classes.', 'turn my ceramics classes into a team offsite that companies actually book', 'an HR or people lead who plans offsites and will react to my pitch', 'Partnerships', 'selling ceramics offsites to companies'],
  ['Co-founder of a payroll startup for restaurants.', 'hire our first two engineers without a recruiter', 'someone who has built an early engineering team and will look at our job post', 'Hiring', 'hiring the first engineers'],
  ['Writes a newsletter about small-town economics, 11,000 readers.', 'turn my newsletter into a book proposal an agent will read', 'an intro to a nonfiction literary agent or an author who sold a first book', 'Press', 'turning a newsletter into a book'],
  ['Makes natural wine in the Finger Lakes.', 'get my wine onto three restaurant lists in New York City', 'a sommelier or wine director who will taste it and be blunt', 'Distribution', 'getting wine onto restaurant lists'],
  ['Nurse practitioner building a home care staffing service.', 'figure out whether home care agencies will pay for on-demand nurses', 'fifteen minutes with someone who owns or runs a home care agency', 'First customers', 'testing demand with home care agencies'],
  ['Second-year founder of a used outdoor gear marketplace.', 'cut our return rate, which is eating most of our margin', 'an operator who has fixed returns at a marketplace and can look at our numbers', 'Product', 'fixing marketplace returns'],
  ['Architect designing backyard cottages.', 'find a modular builder who can produce our cottage design at a fixed price', 'an intro to someone in modular construction or prefab manufacturing', 'Manufacturing', 'finding a modular builder'],
  ['Runs a youth soccer nonprofit in Dorchester.', 'fund a second season of free summer clinics for 200 kids', 'a conversation with a foundation officer or a company that sponsors youth sports', 'Fundraising', 'funding free youth soccer clinics'],
  ['Founder of a skincare brand made for darker skin tones.', 'get stocked at one national retailer without giving up our margins', 'a buyer or former buyer at a beauty retailer who will explain how the deal really works', 'Retail', 'landing a national retail account'],
  ['Software engineer working on a side project for tenant rights.', 'decide whether to turn my tenant rights tool into a nonprofit or a company', 'advice from someone who has run a civic tech project in either form', 'Mentorship', 'choosing nonprofit or company'],
  ['Documentary filmmaker finishing a feature about fishing towns.', 'get my documentary in front of festival programmers this year', 'an intro to a programmer or a producer who has been through the festival circuit', 'Press', 'getting a documentary into festivals'],
  ['Founder of an invoicing tool for freelancers.', 'figure out pricing, because we have 400 users and almost nobody pays', 'an hour with someone who has priced a freemium product and lived with the results', 'Pricing', 'pricing a freemium invoicing tool'],
  ['Physical therapist launching a clinic for runners.', 'fill my calendar in the first three months after opening', 'an intro to running clubs or race organizers in Boston', 'Community', 'filling a new running clinic'],
  ['Mechanical engineer building an e-bike cargo trailer.', 'find a contract manufacturer for a 500-unit first run', 'someone who has done a first production run of a physical product and can name names', 'Manufacturing', 'finding a contract manufacturer'],
  ['Former journalist, now head of comms at a health startup.', "get our founder's story into a national outlet without hiring a PR firm", 'a reporter or editor who covers health and will tell me what they actually want', 'Press', 'getting national health coverage'],
  ['Runs a two-person accounting firm for creative businesses.', 'double our client list without lowering our rates', 'intros to studio owners, agencies, or makers who hate doing their own books', 'First customers', 'growing an accounting client list'],
  ['PhD student in materials science thinking about a startup.', 'find out if my battery coating research could be a company', 'an honest read from someone who has spun research out of a university', 'Mentorship', 'spinning research out of a lab'],
  ['Owns a bookstore and cafe in a small coastal town.', 'make the shop work in winter, when foot traffic drops by 70 percent', 'ideas from anyone who has run a seasonal business and made it through the off months', 'Community', 'getting through the winter season'],
  ['Founder of a logistics app for independent pharmacies.', 'close our first enterprise pilot with a pharmacy chain', 'an intro to someone in pharmacy operations at a regional chain', 'Partnerships', 'closing a pharmacy chain pilot'],
  ['Marketing lead at a Series A fintech.', 'build a referral program that does not feel like a coupon scheme', 'a call with someone who designed a referral loop that grew a product', 'Distribution', 'designing a referral program'],
  ['Chef and caterer focused on West African food.', 'launch a frozen jollof line in grocery stores', 'someone who has taken a food product from kitchen to grocery shelf', 'Retail', 'launching a frozen food line'],
  ['Founder of a hiring platform for skilled trades.', 'reach electricians and plumbers who are not on LinkedIn', 'an intro to a trade union rep or a trade school director', 'Distribution', 'reaching tradespeople offline'],
  ['Musician and producer starting a small label.', 'sign three artists and release their records properly in year one', 'advice from someone who has run an indie label on a small budget', 'Mentorship', 'starting an indie label'],
  ['Founder of a mental health app for college athletes.', 'partner with two athletic departments for a spring pilot', 'an intro to an athletic director or a team physician', 'Partnerships', 'piloting with athletic departments'],
  ['Former banker learning to code at night.', 'ship my first real app and get one stranger to use it', 'a developer who will review my code for an hour and not be polite about it', 'Career change', 'shipping a first app'],
  ['Builds affordable housing as a nonprofit developer.', 'find patient capital for a 40-unit project in Worcester', 'a conversation with an impact investor or a community lender', 'Fundraising', 'financing affordable housing'],
  ['Founder of a translation service for clinics.', 'get our first hospital contract signed before our runway ends in March', 'someone who has sold into a hospital and knows how procurement moves', 'First customers', 'getting a first hospital contract'],
  ['Interior designer who wants to work on hotels.', 'land my first hospitality project after ten years of residential work', 'an intro to a boutique hotel owner or developer opening a property', 'Career change', 'landing a first hotel project'],
  ['CTO of a seed-stage legal software company.', 'get SOC 2 done in six weeks so a big customer will sign', 'someone who has been through SOC 2 at a small company and knows which shortcuts are fine', 'Product', 'getting through SOC 2 fast'],
  ['Runs a coworking space for parents with childcare on site.', 'open a second location in a suburb', 'an intro to a landlord or town official who wants this kind of tenant', 'Real estate', 'opening a second coworking site'],
  ['Founder of a compostable packaging company.', 'convince one mid-size coffee roaster to switch to our compostable bags', 'an intro to the owner or ops lead at a roaster doing over a million in sales', 'First customers', 'landing a coffee roaster account'],
  ['Data scientist at a public health agency.', 'move into climate work without starting over at the bottom', 'a conversation with someone who made the jump from public health to climate', 'Career change', 'moving into climate work'],
  ['Founder of a language school for immigrant workers.', 'get employers to pay for English classes for their staff', 'an HR director at a hotel, hospital, or factory who will hear me out', 'Partnerships', 'selling employer-paid English classes'],
  ['Two-time founder, now advising and thinking about the next thing.', 'find a co-founder for an idea in insurance for gig workers', 'meeting operators who know insurance and want to build', 'Hiring', 'finding a co-founder in insurance'],
  ['Photographer moving into commercial work.', 'book three brand shoots with companies whose products I actually use', 'an intro to a brand or creative director at a consumer company', 'First customers', 'booking brand shoots'],
  ['Founder of an app that helps families split elder care.', 'get 1,000 families on the waitlist before we build the paid tier', 'someone who has grown a waitlist through communities rather than ads', 'Distribution', 'growing a caregiving waitlist'],
  ['Furniture maker with a one-person shop.', 'hire my first apprentice and actually teach them well', 'advice from a maker who has trained someone and kept them', 'Hiring', 'training a first apprentice'],
  ['Head of operations at a growing restaurant group.', 'open a commissary kitchen to supply our four locations', 'a call with someone who has built or run a commissary', 'Expansion', 'building a commissary kitchen'],
  ['Founder of a soil data startup for farmers.', 'find a design partner farm in the Midwest for our soil carbon tool', 'an intro to a farmer or an agronomist who likes trying new tools', 'Partnerships', 'finding a design partner farm'],
  ['Comedian building a live show into a podcast.', 'turn a monthly live show into a podcast that pays for itself', 'someone who has sold podcast sponsorships at a small scale', 'Distribution', 'funding a comedy podcast'],
  ['Founder of an early-stage robotics company for warehouses.', 'hire a head of sales who has sold hardware into logistics', 'an intro to a sales leader who has done it or knows who has', 'Hiring', 'hiring a hardware sales lead'],
  ['Pediatrician starting a parenting education company.', 'decide whether to sell to parents directly or through employers', 'an hour with someone who has sold a family benefit to HR teams', 'Pricing', 'choosing a sales channel'],
  ['Recent MBA, joined the family manufacturing business.', 'modernize our 60-year-old metal shop without upsetting the people who built it', 'a conversation with someone who took over a family business and changed it carefully', 'Mentorship', 'modernizing a family manufacturer'],
  ['Founder of a fitness studio for people over 60.', 'license our class format to studios in other cities', 'someone who has franchised or licensed a fitness concept', 'Expansion', 'licensing a fitness format'],
  ['Product manager at a health insurer.', 'understand how early founders think so I can partner with them', 'coffee with three founders building in health care', 'Partnerships', 'partnering with health founders'],
  ['Opening a natural wine bar in Portland, Maine.', 'finish the build-out and open by June without going over budget', 'a contractor recommendation from someone who has opened a bar in Maine', 'Real estate', 'opening a wine bar on budget'],
  ['Founder of a carbon accounting tool for construction.', 'get a general contractor to use our tool on one real job', 'an intro to a project executive at a mid-size general contractor', 'First customers', 'landing a contractor pilot'],
  ['Organizer of a 3,000-person tech meetup.', 'find sponsors that fit the community instead of just paying for logos', 'an intro to a developer relations lead at a company our members already like', 'Partnerships', 'finding meetup sponsors'],
  ['Founder of an AV equipment rental company.', 'expand from Boston to New York without opening a warehouse yet', 'talking to someone who has run a rental business across two cities', 'Expansion', 'expanding to a second city'],
  ['Former Olympic rower, now in finance.', 'start an angel portfolio and see good early deals', 'being introduced to founders raising pre-seed in consumer or sports', 'Mentorship', 'building an angel portfolio'],
  ['Founder of a tutoring marketplace for adult learners.', 'lower our cost to find a new tutor below $40', 'advice from someone who has built the supply side of a marketplace', 'Product', 'recruiting tutors cheaply'],
  ['Clinical researcher building a trial recruitment tool.', 'sign one pharma sponsor for a paid pilot', 'an intro to someone in clinical operations at a sponsor or research organization', 'First customers', 'signing a pharma pilot'],
  ['Fashion designer making workwear for women in the trades.', 'find a factory that will do a 300-piece minimum', 'an intro to a cut-and-sew factory or someone who has used one well', 'Manufacturing', 'finding a small-batch factory'],
  ['Founder of a summer camp for teen founders.', 'fill our first summer session with 40 students', 'an intro to high school counselors or parents who run school groups', 'Community', 'filling a teen founder camp'],
  ['VP of engineering thinking about leaving to start something.', 'test three startup ideas with real customers before I quit', 'ten conversations with people in logistics, health care, or education who will tell me what is broken', 'Career change', 'testing ideas before quitting'],
];

const gives: Give[] = [
  ['I ran ops at a 40-location dental group for six years and will make intros to three office managers.', 'Intros', 'ran ops at a 40-location dental group'],
  ["I've negotiated eleven retail leases in New England and can look at your term sheet before you sign.", 'Advice', 'has negotiated eleven retail leases'],
  ["I'm a former curriculum director for a district of 14,000 students. I'll tell you exactly how buying works.", 'Advice', 'spent years as a district curriculum director'],
  ["I'm a partner at a climate fund and I'll take a first meeting with anyone building in heat or buildings.", 'Capital', 'writes first checks in climate'],
  ["I've hired four founding designers. Happy to review portfolios or run a mock interview.", 'Advice', 'has hired four founding designers'],
  ['I plan offsites for a 900-person company and can bring a new idea to the right people on our team.', 'Intros', 'plans offsites for a 900-person company'],
  ['I built the first engineering team at two startups and will rewrite your job post with you.', 'Skills', 'built two early engineering teams'],
  ["My agent sold my first book and I'll introduce you if your proposal is ready.", 'Intros', 'sold a first nonfiction book'],
  ["I'm the wine director for three restaurants in Brooklyn. Bring a bottle and I'll taste it with you.", 'Time', 'runs wine lists for three Brooklyn restaurants'],
  ['I owned a home care agency for nine years and sold it. Ask me anything about how they buy.', 'Advice', 'owned and sold a home care agency'],
  ["I cut returns from 14 percent to 6 percent at a resale marketplace. I'll go through your data with you.", 'Skills', 'cut marketplace returns by more than half'],
  ['I run sales at a modular home factory in Maine and can get you a real quote.', 'Intros', 'runs sales at a modular home factory'],
  ['I give out grants at a family foundation focused on kids in Boston. I can explain what we look for.', 'Capital', 'makes youth grants at a Boston foundation'],
  ['I was a beauty buyer for eight years and will walk you through a retail deal line by line.', 'Advice', 'spent eight years as a beauty buyer'],
  ["I've run a civic tech nonprofit and a civic tech company. I'll tell you which one I'd pick for you.", 'Advice', 'has run civic tech as both a nonprofit and a company'],
  ['I programmed shorts at a major festival for five years and can read your submission plan.', 'Advice', 'programmed films at a major festival'],
  ["I've set pricing at three software companies, including one that went from free to $9M in revenue.", 'Skills', 'has priced three software products'],
  ['I run a running club with 600 members and will put your clinic in front of them.', 'Intros', 'runs a 600-member running club'],
  ["I source contract manufacturers in Asia and the US for hardware startups. I'll share my list.", 'Intros', 'sources contract manufacturers for hardware'],
  ["I'm a health editor at a national magazine and I'll tell you what makes me open a pitch.", 'Advice', 'edits health coverage at a national magazine'],
  ['I own a design studio with 20 people and know a dozen studios that need better bookkeeping.', 'Intros', 'runs a 20-person design studio'],
  ['I spun a company out of MIT and will walk you through licensing and the first year.', 'Advice', 'spun a company out of MIT'],
  ["I've run a seasonal inn for twelve years and have a winter playbook I'll share.", 'Advice', 'runs a seasonal inn and has a winter playbook'],
  ['I ran pharmacy operations for a regional chain with 180 stores.', 'Intros', 'ran operations at a 180-store pharmacy chain'],
  ['I designed the referral program at a consumer fintech that drove a third of signups.', 'Skills', 'built a referral loop that drove a third of signups'],
  ['I took a sauce brand from farmers markets to 1,200 grocery stores and can introduce you to my broker.', 'Intros', 'took a food brand into 1,200 grocery stores'],
  ["I'm on the board of an electricians' union local and can set up a meeting.", 'Intros', "sits on an electricians' union board"],
  ["I ran an indie label for seven years. I'll share our release budget template.", 'Advice', 'ran an indie record label'],
  ["I'm a team physician for a Division I athletic department and know most of the ADs in the conference.", 'Intros', 'works as a team physician in Division I athletics'],
  ["I'm a senior engineer and will do a real, honest code review for anyone shipping their first app.", 'Time', 'does honest code reviews for first apps'],
  ["I lend for a community lender focused on housing and I'll look at your project numbers.", 'Capital', 'lends to housing projects'],
  ['I sold software into 30 hospitals and can map out a procurement process for you.', 'Advice', 'has sold software into 30 hospitals'],
  ["I develop boutique hotels and we're picking a designer for a property next year.", 'Intros', 'develops boutique hotels'],
  ["I led SOC 2 at a 15-person startup in five weeks. I'll share the exact plan.", 'Skills', 'got a small startup through SOC 2 in five weeks'],
  ["I'm on the economic development board in Newton and we want family-friendly businesses.", 'Intros', 'sits on a town economic development board'],
  ["I own a coffee roaster doing $3M a year and I'm open to switching packaging.", 'Time', 'owns a $3M coffee roaster'],
  ['I moved from epidemiology to climate risk two years ago and will tell you how I did it.', 'Advice', 'moved from public health into climate'],
  ["I'm HR director at a hotel group with 2,000 employees.", 'Intros', 'runs HR at a 2,000-person hotel group'],
  ["I spent ten years in insurance underwriting and I'm looking for something new to build.", 'Time', 'spent ten years in insurance underwriting'],
  ["I'm a creative director at an outdoor brand and we hire photographers every quarter.", 'Intros', 'hires photographers as a creative director'],
  ["I grew a parenting community to 80,000 members with no ad budget. I'll share what worked.", 'Advice', 'grew an 80,000-member community without ads'],
  ["I've trained six apprentices in my woodshop and can tell you what I'd do differently.", 'Advice', 'has trained six woodshop apprentices'],
  ['I built a commissary for a 12-unit restaurant group and will walk you through the floor plan.', 'Skills', 'built a commissary for a 12-unit group'],
  ['My family farms 2,400 acres in Iowa and we like testing new tools.', 'Space', 'farms 2,400 acres and tests new tools'],
  ['I sell podcast ads for an independent network and can explain small-show rates.', 'Advice', 'sells ads for an independent podcast network'],
  ["I've led sales at two warehouse automation companies and know who's good.", 'Intros', 'led sales at two warehouse automation companies'],
  ['I buy benefits for a 5,000-person company and see dozens of family benefit pitches a year.', 'Advice', 'buys benefits for a 5,000-person company'],
  ["I took over my father's machine shop and changed it slowly. Happy to talk it through.", 'Time', 'took over and modernized a family machine shop'],
  ['I franchised a yoga studio concept to 18 locations.', 'Advice', 'franchised a studio concept to 18 locations'],
  ["I've founded two health care startups and I'm always up for coffee with someone on the insurer side.", 'Time', 'has founded two health care startups'],
  ["I opened two bars in Maine and have a contractor I'd hire again tomorrow.", 'Intros', 'opened two bars in Maine'],
  ["I'm a project executive at a mid-size general contractor and we're looking at carbon tools.", 'Intros', 'runs projects at a mid-size general contractor'],
  ['I lead developer relations at a database company and we sponsor community events.', 'Capital', 'sponsors community events through developer relations'],
  ['I run a 9,000-square-foot event space in Brooklyn and have room for gear and people.', 'Space', 'runs a 9,000-square-foot event space'],
  ['I invest pre-seed in consumer and sports and share deal flow with new angels.', 'Capital', 'invests pre-seed in consumer and sports'],
  ['I built the supply side of a tutoring marketplace from zero to 4,000 tutors.', 'Skills', "grew a marketplace's supply to 4,000 tutors"],
  ['I work in clinical operations at a mid-size research organization and know who signs pilots.', 'Intros', 'works in clinical operations'],
  ["I've produced apparel with five small factories and will share the two I trust.", 'Intros', 'has produced apparel with five small factories'],
  ["I'm a high school counselor and lead a network of 40 counselors in Massachusetts.", 'Intros', 'leads a network of 40 school counselors'],
  ['I have a quiet office in Cambridge with two desks free on Tuesdays and Thursdays.', 'Space', 'has free desks in a Cambridge office'],
];

const altHelps = [
  'a 20-minute call with someone who has already done it',
  'an intro to one buyer who will be honest with me about price',
  'someone who will read my plan and point at the weakest part',
  'a person who knows the people I should be talking to in Boston',
  'one conversation with an operator who has hit this exact wall',
  'a second set of eyes on my numbers before I commit',
  'meeting two people a year ahead of me on the same problem',
  'an intro to someone who says yes to small pilots',
  'advice from someone who learned this the expensive way',
  'a warm intro instead of another cold email',
];

const firsts = ['Maya', 'Theo', 'Priya', 'Jonah', 'Amara', 'Felix', 'Lucia', 'Sam', 'Noor', 'Owen', 'Hana', 'Marcus', 'Ines', 'Caleb', 'Yara', 'Rafael', 'Grace', 'Idris', 'Tess', 'Kenji', 'Zoe', 'Mateo', 'Leila', 'Ben', 'Asha', 'Hugo', 'Nadia', 'Eli', 'Rosa', 'Dmitri', 'June', 'Kofi', 'Margot', 'Wes', 'Simone', 'Arjun', 'Clara', 'Tomas', 'Bea', 'Ravi'];
const lasts = ['Okafor', 'Lindqvist', 'Raman', 'Feld', 'Castellano', 'Brennan', 'Achebe', 'Moreau', 'Haddad', 'Whitaker', 'Tanaka', 'Osei', 'Vargas', 'Delacroix', 'Kowalski', 'Mensah', 'Park', 'Sullivan', 'Abara', 'Rossi', 'Nakamura', 'Ferreira', 'Holloway', 'Bakshi', 'Quinn', 'Adeyemi', 'Larsen', 'Ortiz', 'Hartley', 'Sato', 'Novak', 'Carrow', 'Iyer', 'Dunmore', 'Beaumont', 'Okonkwo', 'Reyes', 'Lund', 'Ashworth', 'Kim'];

export const ME_ID = 'p000';

export function composeDream(trying: string, help: string): string {
  const t = trying.trim().replace(/[.\s]+$/, '');
  const h = help.trim().replace(/[.\s]+$/, '');
  return `I'm trying to ${t}, and the thing that would help most is ${h}.`;
}

const rand = mulberry32(7);

const dentalOffers: Record<number, Give> = {
  1: ['I ran operations at a 40-location dental group for six years. I can introduce you to three office managers who choose scheduling software.', 'Intros', 'can introduce you to three dental office managers'],
  2: ['My sister runs a dental practice in Cambridge. I can arrange a short call so you can learn how her team books appointments.', 'Intros', 'can arrange a call with a dental practice owner'],
  3: ['I help independent dental practices choose their software. I can review your demo and introduce you to a practice that is replacing its scheduling system.', 'Advice', 'helps dental practices choose scheduling software'],
};

const defaultPeople: Person[] = Array.from({ length: 120 }, (_, i) => {
  const g = goals[i % 60];
  const gv = dentalOffers[i] ?? gives[(i * 37 + 11 + Math.floor(i / 60) * 7) % 60];
  const help = i < 60 ? g[2] : altHelps[i % altHelps.length];
  const eventIds = i < 34 ? ['e1'] : i < 86 ? ['e2'] : ['e3'];
  if (i === 0) eventIds.push('e3');
  const r = rand();
  const status: PersonStatus = i <= 3 ? 'network' : r < 0.76 ? 'network' : r < 0.9 ? 'onboarding' : 'invited';
  const name = `${firsts[i % 40]} ${lasts[(i + Math.floor(i / 40) * 13) % 40]}`;
  return {
    id: `p${String(i).padStart(3, '0')}`,
    name,
    bio: g[0],
    trying: g[1],
    help,
    dream: composeDream(g[1], help),
    dreamShort: g[4],
    theme: g[3],
    give: gv[0],
    giveCategory: gv[1],
    giveShort: gv[2],
    eventIds,
    status,
    joinedAt: new Date(NOW - Math.floor(rand() * 14 * 24) * 3600e3).toISOString(),
  };
});

export const people = colivingDemo ? colivingPeople : defaultPeople;
export const peopleById: Record<string, Person> = Object.fromEntries(people.map((p) => [p.id, p]));
