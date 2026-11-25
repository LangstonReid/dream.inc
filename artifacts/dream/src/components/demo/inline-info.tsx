import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { colivingDemo } from '@/lib/runtime-mode';

const help:Record<string,[string,string]>={
  Suggested:['All current suggestions, including introductions accepted by the community team and those still awaiting review.','Tip: The note separates team acceptance from waiting; both residents still choose whether to meet.'],
  Invited:['Everyone who has joined this community, including residents still finishing their profile.','Tip: Compare this with In the network to see who still needs a little help getting started.'],
  'In the network':['Residents who have finished sharing their Dreams and Gives.','Tip: Read a few profiles before deciding which introductions to make.'],
  'Matches made':['Introductions the community team has approved, not just suggestions waiting for review.','Tip: Both residents still choose whether to meet.'],
  'Intros accepted':['Introductions where both residents have said yes.','Tip: Look at conversations and reported help next, rather than treating a yes as an outcome.'],
  score:['The number summarises how closely this offer fits this particular Dream.','Tip: Read the reason and both entries before accepting an introduction.'],
  reason:['This explains the specific request and offer behind the introduction.','Tip: Ask whether these two people would understand why you brought them together.'],
  review:['Accept puts this introduction in front of both residents. Skip sets the suggestion aside.','Tip: Nothing is sent from this walkthrough. Try a choice and see the status change.'],
  strictness:['A higher threshold shows fewer, closer suggestions for this community.','Tip: Start in the middle, read the results and adjust for the kind of community you run.'],
  'join link':['This is the invitation residents use to join this community.','Tip: Share one link in your welcome message, then help new arrivals write specific Dreams and Gives.'],
  'resident match':['This person has an offer that fits something you asked for, or needs something you can offer.','Tip: Notice the house or alumni label. Your next connection may be beyond your own kitchen.'],
  consent:['Both people choose whether they would like an introduction. Contact details stay private until both say yes.','Tip: Say yes when it feels useful. Not now is fine too.'],
  Dreams:['Three specific things you would like help doing, learning or changing.','Tip: Name a small next step someone could help with, not just a broad ambition.'],
  Gives:['Three practical things you are comfortable offering another person.','Tip: A local walk, an honest portfolio review or a seat at dinner all count.'],
  'impact report':['A short report of participation, introductions and resident-reported help, with approved anonymous stories.','Tip: Download it for your team. Use Copy demo link to share this whole walkthrough with a colleague.'],
  'card-q1':['These stages count people, from joining to reporting that an introduction helped.','Tip: Look for the biggest drop between stages before choosing where to spend your time.'],
  'card-q2':['Requests and offers are counted separately by topic. They do not need to be balanced.','Tip: A gap in career introductions might be a reason to invite an alumnus, not ask residents to write more.'],
  'card-q3':['These topics come from the Dreams and Gives residents chose to share.','Tip: Open a topic and read the actual words before planning a house activity.'],
  'card-q4':['Activity shows when people joined, received introductions and started talking.','Tip: A busy week is a useful signal, but messages alone do not prove someone got help.'],
  'card-q5':['This compares participation and outcomes across your communities using the same definitions.','Tip: Compare the share of residents connecting, not just the largest raw number.'],
};
export function InlineDemoInfo({topic}:{topic:string}){
  if(!colivingDemo)return null;
  const lines=help[topic]??help.reason;
  return <Popover><PopoverTrigger asChild>
    <button type="button" className="ml-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line text-[12px] font-sans font-medium normal-case tracking-normal text-ink-muted hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label={`About ${topic}`} data-testid={`info-${topic.toLowerCase().replace(/\s+/g,'-')}`}>?</button>
  </PopoverTrigger><PopoverContent side="bottom" align="start" className="z-[90] max-w-[calc(100vw-32px)] rounded-2xl border-line bg-paper p-4 font-sans text-sm leading-relaxed shadow-lg">
    <p>{lines[0]}</p><p className="mt-2 text-ink-muted">{lines[1]}</p>
  </PopoverContent></Popover>;
}
