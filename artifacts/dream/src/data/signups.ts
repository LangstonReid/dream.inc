import { NOW } from './rng';
import { people } from './people';

export interface SignupPoint {
  date: string;
  label: string;
  count: number;
}

function dayKey(t: number) {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** Daily sign-ups over the last 14 days for one event, or all events when no id is given. */
export function signupSeries(eventId?: string): SignupPoint[] {
  const days = Array.from({ length: 14 }, (_, i) => NOW - (13 - i) * 86400e3);
  const pool = people.filter((p) => !eventId || p.eventIds.includes(eventId));
  return days.map((t) => {
    const key = dayKey(t);
    const d = new Date(t);
    return {
      date: d.toISOString(),
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      count: pool.filter((p) => dayKey(new Date(p.joinedAt).getTime()) === key).length,
    };
  });
}
