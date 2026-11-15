import { ArrowLeftRight, Bell, HandHeart } from 'lucide-react';
import { OnboardFrame, PrimaryBar, StepHead } from '@/components/attendee/onboard-frame';
import type { StepProps } from './types';

const BLOCKS = [
  { Icon: Bell, title: "You'll get notified when there's a match.", body: "We'll tell you when someone here can help with one of your dreams, or when you can help with one of theirs." },
  { Icon: HandHeart, title: "It's not a trade.", body: "If someone reaches out to help you, you don't owe them anything in return. And if you're matched to help someone, they don't have to give you something back." },
  { Icon: ArrowLeftRight, title: 'Matches go both ways.', body: "Sometimes you're the one getting help. Sometimes you're the one giving it. The network balances out over time, not person to person." },
];

export function HowStep({ go, frame }: StepProps) {
  return (
    <OnboardFrame {...frame} footer={<PrimaryBar label="Got it, create my account" onClick={() => go('account')} />}>
      <StepHead title="One last thing about how this works" />
      <ol className="flex flex-col gap-3">
        {BLOCKS.map(({ Icon, title, body }, i) => (
          <li key={title} className="card-flat flex gap-4 p-5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent" aria-hidden><Icon size={19} /></span>
            <div>
              <p className="font-display text-[20px] leading-[1.25] text-ink"><span className="sr-only">{i + 1}. </span>{title}</p>
              <p className="mt-1.5 text-[14px] leading-[1.55] text-ink-muted">{body}</p>
            </div>
          </li>
        ))}
      </ol>
    </OnboardFrame>
  );
}
