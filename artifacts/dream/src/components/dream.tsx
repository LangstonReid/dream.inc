import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { demoMode } from '@/lib/runtime-mode';
import { ROLE_INFO, demoRoleFor } from './demo/demo-config';
import { InlineDemoInfo } from './demo/inline-info';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { avatarTone, initials } from '@/lib/selectors';
import type { DreamEvent } from '@/data/types';
import { savedEventLogo } from '@/lib/live/event-branding';

export const SPRING: [number, number, number, number] = [0.34, 1.56, 0.64, 1];

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  const { pathname } = useLocation();
  return (
    <motion.div
      initial={demoMode ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={demoMode ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={className}
    >
      {demoMode && <p className="demo-page-role" data-testid="text-page-role">Viewing as {ROLE_INFO[demoRoleFor(pathname)].label}</p>}
      {children}
    </motion.div>
  );
}

export function Cascade({ children, index, className }: { children: ReactNode; index: number; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, ease: SPRING, delay: index * 0.06 }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function Wordmark({ to = '/', className, light }: { to?: string; className?: string; light?: boolean }) {
  return (
    <Link
      to={to}
      data-testid="link-wordmark"
      aria-label="Dream home"
      className={cn('inline-flex min-h-11 w-[124px] shrink-0 items-center rounded-md focus-visible:outline-2 focus-visible:outline-accent', light && 'rounded-lg bg-paper px-2', className)}
    >
      <img
        src={`${import.meta.env.BASE_URL}dream-logo-transparent.png`}
        alt="dream"
        width={248}
        height={72}
        className="block h-auto w-full"
      />
    </Link>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('eyebrow', className)}>{children}</p>;
}

export function Avatar({ name, size = 40, className, seed }: { name: string; size?: number; className?: string; seed?: string }) {
  const tone = avatarTone(seed ?? name);
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-display text-paper select-none', className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4), background: `var(--av-${tone})`, letterSpacing: '-0.02em' }}
    >
      {initials(name)}
    </span>
  );
}

export function EventMark({ event, size = 40, className }: { event: Pick<DreamEvent, 'logoText' | 'logoImage' | 'iconImage' | 'accent' | 'eventLogoPath'>; size?: number; className?: string }) {
  const mark = savedEventLogo(event.eventLogoPath) ?? event.iconImage ?? event.logoImage;
  const [failed,setFailed]=useState<string>();
  if (mark&&mark!==failed) {
    return <img src={mark} alt="" onError={()=>setFailed(mark)} data-testid="event-logo"
      className={cn('shrink-0 rounded-full object-contain bg-white border border-line', className)} style={{ width: size, height: size }} />;
  }
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-mono text-paper', className)}
      style={{ width: size, height: size, background: event.accent, fontSize: Math.max(10, Math.round(size * 0.3)), letterSpacing: '0.04em' }}
      aria-hidden
    >
      {event.logoText}
    </span>
  );
}

export function Dots({ className, label = 'Loading' }: { className?: string; label?: string }) {
  return (
    <span role="status" aria-label={label} className={cn('inline-flex items-center gap-1.5 text-ink-muted', className)}>
      <span className="breathing-dot" />
      <span className="breathing-dot" />
      <span className="breathing-dot" />
    </span>
  );
}

export function EmptyState({ sentence, action, className }: { sentence: string; action?: { label: string; to?: string; onClick?: () => void }; className?: string }) {
  return (
    <div className={cn('card-flat flex flex-col items-center gap-6 px-6 py-14 text-center', className)} data-testid="empty-state">
      <p className="display max-w-[22ch] text-[26px] leading-[1.2]">{sentence}</p>
      {action &&
        (action.to ? (
          <Link to={action.to} className="btn btn-outline" data-testid="button-empty-action">
            {action.label}
          </Link>
        ) : (
          <button className="btn btn-outline" onClick={action.onClick} data-testid="button-empty-action">
            {action.label}
          </button>
        ))}
    </div>
  );
}

export function BrowserFrame({ children, url = 'dream.inc/matches', className }: { children: ReactNode; url?: string; className?: string }) {
  return (
    <div className={cn('card card-lg overflow-hidden', className)}>
      <div className="flex items-center gap-3 border-b border-line bg-paper-2 px-4 py-3">
        <div className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-line-strong opacity-50" />
          <span className="h-2.5 w-2.5 rounded-full bg-line-strong opacity-50" />
          <span className="h-2.5 w-2.5 rounded-full bg-line-strong opacity-50" />
        </div>
        <div className="mx-auto rounded-full bg-paper px-4 py-1 font-mono text-[11px] text-ink-muted">{url}</div>
        <div className="w-[42px]" />
      </div>
      <div className="bg-paper">{children}</div>
    </div>
  );
}

export function Chip({ active, onClick, children, testId, className }: { active?: boolean; onClick?: () => void; children: ReactNode; testId?: string; className?: string }) {
  return (
    <button type="button" className={cn('chip', className)} data-active={active ? 'true' : 'false'} aria-pressed={!!active} onClick={onClick} data-testid={testId}>
      {children}
    </button>
  );
}

export function SectionHead({ eyebrow, title, className, children }: { eyebrow: string; title: ReactNode; className?: string; children?: ReactNode }) {
  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="h2">{title}</h2>
      {children}
    </div>
  );
}

export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div className="card p-5 lg:p-6" data-testid={`stat-${label.toLowerCase().replace(/\s+/g, '-')}`}>
      <p className="eyebrow">{label}<InlineDemoInfo topic={label}/></p>
      <p data-stat className="mt-3 text-[34px] font-medium leading-none tracking-[-0.02em] text-ink tabular-nums">{value}</p>
      {note && <p className="caption mt-2">{note}</p>}
    </div>
  );
}

export function eventStyle(accent: string, theme: 'light' | 'dark' = 'light', accentColor = accent): CSSProperties {
  return {
    ['--accent' as string]: accent,
    ['--accent-soft' as string]: `color-mix(in srgb, ${accentColor} 11%, var(--paper))`,
    ...(theme === 'dark' ? {
      ['--paper' as string]: '#181614',
      ['--paper-2' as string]: '#211e1b',
      ['--paper-3' as string]: '#302b26',
      ['--ink' as string]: '#f7f3eb',
      ['--ink-2' as string]: '#e5dfd5',
      ['--ink-muted' as string]: '#b8afa3',
      ['--line' as string]: 'rgba(255,255,255,0.14)',
      ['--line-strong' as string]: 'rgba(255,255,255,0.36)',
      ['--card-surface' as string]: '#211e1b',
    } : {}),
  } as CSSProperties;
}

export function LineChart({ data, height = 180 }: { data: { label: string; count: number }[]; height?: number }) {
  const w = 600;
  const pad = 8;
  const max = Math.max(4, ...data.map((d) => d.count));
  const pts = data.map((d, i) => [pad + (i * (w - pad * 2)) / Math.max(1, data.length - 1), height - pad - (d.count / max) * (height - pad * 2 - 12)]);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const total = data.reduce((a, b) => a + b.count, 0);
  return (
    <figure>
      <svg viewBox={`0 0 ${w} ${height}`} className="h-auto w-full" role="img" aria-label={`Sign-ups over 14 days, ${total} total`}>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={0} x2={w} y1={height * f} y2={height * f} className="stroke-line" strokeWidth={1} strokeDasharray="2 4" />
        ))}
        <path d={path} fill="none" className="stroke-accent" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {pts.map((p, i) => (
          <circle key={i} cx={p[0]} cy={p[1]} r={3} className="fill-paper stroke-ink" strokeWidth={1.5} vectorEffect="non-scaling-stroke">
            <title>{`${data[i].label}: ${data[i].count}`}</title>
          </circle>
        ))}
      </svg>
      <figcaption className="mt-3 flex justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-ink-muted">
        <span>{data[0]?.label}</span>
        <span>{data[Math.floor(data.length / 2)]?.label}</span>
        <span>{data[data.length - 1]?.label}</span>
      </figcaption>
    </figure>
  );
}
