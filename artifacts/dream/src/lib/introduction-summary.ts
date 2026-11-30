export interface IntroductionSummary {
  name: string;
  direction?: 'help-you' | 'help-other';
  dream?: string;
  give?: string;
  unlocked: boolean;
}

// Summarise saved entries, never infer the giver from names or generated prose.
function excerpt(value: string): string {
  const first = value.trim().split(/(?<=[.!?])\s+/)[0].replace(/[.!?]+$/, '');
  if (first.length <= 130) return first;
  return `${first.slice(0, 127).replace(/\s+\S*$/, '')}…`;
}

export function introductionSummary(thread: IntroductionSummary): string {
  if (!thread.unlocked) return 'This introduction is no longer available.';
  if (!thread.direction) return 'Your community introduced you; the original match details are unavailable.';
  const giver = thread.direction === 'help-you' ? thread.name : 'You';
  const dreamer = thread.direction === 'help-you' ? 'you' : thread.name;
  const roles = `${giver} (giver) and ${dreamer} (dreamer)`;
  if (thread.dream?.trim() && thread.give?.trim()) {
    return `${roles} were matched because the Give “${excerpt(thread.give)}” supports the Dream “${excerpt(thread.dream)}”.`;
  }
  return `${roles} were introduced through your community; the original Dream and Give are not both available.`;
}
