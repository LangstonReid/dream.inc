import { InviteVisual } from './InviteVisual';
import { PhoneEntry } from './PhoneEntry';
import { MatchReveal } from './MatchReveal';
import { ApproveQueue } from './ApproveQueue';
import { ReportVisual } from './ReportVisual';

/** Phase 3: static final state for every step. Timelines arrive in phase 4. */
export function StepVisual({ id }: { id: string; playing: boolean }) {
  switch (id) {
    case 'invite': return <InviteVisual />;
    case 'share': return <PhoneEntry />;
    case 'find': return <MatchReveal />;
    case 'approve': return <ApproveQueue />;
    default: return <ReportVisual />;
  }
}
