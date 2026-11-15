import type { ComponentProps } from 'react';
import type { DreamEvent } from '@/data/types';
import type { OnboardFrame } from '@/components/attendee/onboard-frame';
import type { Draft, Step } from '@/lib/attendee/types';

export type FrameProps = Omit<ComponentProps<typeof OnboardFrame>, 'children' | 'footer'>;

export interface StepProps {
  ev: DreamEvent;
  draft: Draft;
  set: (fn: (d: Draft) => Draft) => void;
  go: (s: Step, opts?: { replace?: boolean }) => void;
  back: () => void;
  frame: FrameProps;
}

export function withTimeout<T>(p: Promise<T>, ms = 12000): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}
