// Onboarding funnel log, kept in this browser. Contains no answer text.
import type { OnboardMode } from './types';
import { colivingDemo } from '../runtime-mode';

export type FunnelType = 'view' | 'mode' | 'completed';
export interface FunnelEvent {
  eventId: string;
  session: string;
  type: FunnelType;
  screen: string;
  mode?: OnboardMode;
  at: string;
}

const KEY = colivingDemo?'attendee-funnel-coliving-v1':'attendee-funnel-v1';

export function readFunnel(): FunnelEvent[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as FunnelEvent[];
  } catch {
    return [];
  }
}

export function logFunnel(e: Omit<FunnelEvent, 'at'>) {
  try {
    const list = readFunnel();
    const last = list[list.length - 1];
    if (last && last.session === e.session && last.type === e.type && last.screen === e.screen) return;
    list.push({ ...e, at: new Date().toISOString() });
    localStorage.setItem(KEY, JSON.stringify(list.slice(-4000)));
  } catch {
    /* ignore */
  }
}

export const FUNNEL_ORDER = ['welcome', 'mode', 'typed', 'followups', 'coach-1', 'coach-2', 'coach-3', 'coach-4', 'review', 'background', 'structure', 'links', 'contributions', 'how', 'account'];

export interface FunnelSummary {
  started: number;
  completed: number;
  rate: number | null;
  avgMs: number | null;
  modes: { typed: number; coaching: number };
  reach: { screen: string; sessions: number }[];
  dropoff: { screen: string; sessions: number }[];
}

export function summarize(eventId: string): FunnelSummary {
  const list = readFunnel().filter((e) => e.eventId === eventId);
  const bySession = new Map<string, FunnelEvent[]>();
  list.forEach((e) => bySession.set(e.session, [...(bySession.get(e.session) ?? []), e]));
  let completed = 0;
  const times: number[] = [];
  const modes = { typed: 0, coaching: 0 };
  const reach = new Map<string, number>();
  const drop = new Map<string, number>();
  bySession.forEach((evs) => {
    const sorted = [...evs].sort((a, b) => a.at.localeCompare(b.at));
    const seen = new Set(sorted.filter((e) => e.type === 'view').map((e) => e.screen));
    seen.forEach((s) => reach.set(s, (reach.get(s) ?? 0) + 1));
    const mode = [...sorted].reverse().find((e) => e.type === 'mode')?.mode;
    if (mode) modes[mode] += 1;
    const done = sorted.find((e) => e.type === 'completed');
    if (done) {
      completed += 1;
      times.push(new Date(done.at).getTime() - new Date(sorted[0].at).getTime());
    } else {
      const lastView = [...sorted].reverse().find((e) => e.type === 'view');
      if (lastView) drop.set(lastView.screen, (drop.get(lastView.screen) ?? 0) + 1);
    }
  });
  const started = bySession.size;
  return {
    started,
    completed,
    rate: started ? completed / started : null,
    avgMs: times.length ? times.reduce((a, b) => a + b, 0) / times.length : null,
    modes,
    reach: FUNNEL_ORDER.filter((s) => reach.has(s)).map((s) => ({ screen: s, sessions: reach.get(s) ?? 0 })),
    dropoff: FUNNEL_ORDER.filter((s) => drop.has(s)).map((s) => ({ screen: s, sessions: drop.get(s) ?? 0 })),
  };
}
