import type { ReactNode } from 'react';
import { SAMPLE_LABEL } from '@/content/landing';

/** Final phase value: every visual renders its resting, complete state at this phase. */
export const FINAL = 99;

export function Av({ initials, tone, size }: { initials: string; tone: string; size?: number }) {
  return (
    <span className="lp-av" style={{ background: `var(--av-${tone})`, color: 'var(--ink)', ...(size ? { width: size, height: size } : {}) }}>
      {initials}
    </span>
  );
}

/** Soft demo cursor dot. Decorative only. */
export function CursorDot({ x, y, visible, tap }: { x: number; y: number; visible: boolean; tap?: boolean }) {
  return (
    <span
      className="lp-cursor"
      data-visible={visible}
      data-tap={tap ? 'true' : 'false'}
      style={{ transform: `translate(${x}px, ${y}px)` }}
    />
  );
}

/** Tray wrapper: warm tray, sample-data label, visually hidden description, decorative animated layer. */
export function VisualTray({ id, sr, sample = true, children, className = '' }: {
  id: string; sr: string; sample?: boolean; children: ReactNode; className?: string;
}) {
  return (
    <div className={`lp-tray lp-vis ${className}`} data-testid={`visual-${id}`}>
      <p className="sr-only">{sr}</p>
      {sample && <span className="lp-tray__label" data-testid={`label-sample-${id}`}>{SAMPLE_LABEL}</span>}
      <div className="lp-vis__layer" aria-hidden="true">{children}</div>
    </div>
  );
}

export function BrowserFrame({ url, children }: { url: string; children: ReactNode }) {
  return (
    <div className="lp-frame">
      <div className="lp-frame__chrome">
        <div className="lp-frame__dots"><span /><span /><span /></div>
        <div className="lp-frame__url">{url}</div>
      </div>
      {children}
    </div>
  );
}

export function CheckIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SparkIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1l1.6 4.9L14.5 8 9.6 9.6 8 15 6.4 9.6 1.5 8l4.9-2.1z" fill="currentColor" />
    </svg>
  );
}
