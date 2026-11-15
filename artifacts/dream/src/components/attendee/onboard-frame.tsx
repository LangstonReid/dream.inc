import type { ReactNode } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { EventMark } from '@/components/dream';
import { cn } from '@/lib/utils';
import type { DreamEvent } from '@/data/types';

export function Progress({ section, event }: { section: number; event: DreamEvent }) {
  const sections = [`Your ${(event.labelDreams || 'Dreams').toLowerCase()}`, `Your ${(event.labelGives || 'Gives').toLowerCase()}`, 'Finish'];
  return (
    <div className="grid grid-cols-3 gap-2" aria-label={`Step ${section + 1} of 3: ${sections[section]}`} role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={section + 1}>
      {sections.map((s, i) => (
        <div key={s}>
          <div className="h-1 overflow-hidden rounded-full bg-paper-3">
            <div className="h-full origin-left rounded-full bg-accent transition-transform duration-500" style={{ transform: `scaleX(${i < section ? 1 : i === section ? 0.5 : 0})` }} />
          </div>
          <p className={cn('mt-1.5 font-mono text-[10px] uppercase tracking-[0.08em]', i === section ? 'text-ink' : 'text-ink-muted')}>{s}</p>
        </div>
      ))}
    </div>
  );
}

export function OnboardFrame({
  event, section, onBack, banner, onDismissBanner, children, footer,
}: {
  event: DreamEvent; section: number | null; onBack?: () => void; banner?: string | null; onDismissBanner?: () => void; children: ReactNode; footer?: ReactNode;
}) {
  return (
    <div className="min-h-[100dvh] bg-paper">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-[640px] items-center gap-3 px-4 py-3">
          {onBack ? (
            <button type="button" className="icon-btn border-transparent" onClick={onBack} aria-label="Back" data-testid="button-back">
              <ArrowLeft size={18} />
            </button>
          ) : (
            <span className="w-11" />
          )}
          <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
            <EventMark event={event} size={26} />
            <span className="truncate text-[14px] font-medium text-ink">{event.name}</span>
          </div>
          <span className="w-11" />
        </div>
        {section !== null && <div className="mx-auto max-w-[640px] px-5 pb-3"><Progress section={section} event={event} /></div>}
      </header>
      {banner && (
        <div className="mx-auto mt-3 flex max-w-[640px] items-center gap-3 px-5" role="status">
          <p className="flex-1 rounded-xl bg-accent-soft px-4 py-2.5 text-[14px] text-ink" data-testid="text-welcome-back">{banner}</p>
          {onDismissBanner && (
            <button className="icon-btn border-transparent" onClick={onDismissBanner} aria-label="Dismiss"><X size={16} /></button>
          )}
        </div>
      )}
      <main className="mx-auto max-w-[640px] px-5 pb-[calc(140px+env(safe-area-inset-bottom))] pt-6">{children}</main>
      {footer && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/95 backdrop-blur" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
          <div className="mx-auto max-w-[640px] px-5 pt-3">{footer}</div>
        </div>
      )}
    </div>
  );
}

export function PrimaryBar({ label, onClick, disabled, secondary, note, testId = 'button-continue' }: { label: string; onClick: () => void; disabled?: boolean; secondary?: ReactNode; note?: ReactNode; testId?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <button type="button" className="btn btn-accent h-[52px] w-full text-[15px]" onClick={onClick} disabled={disabled} data-testid={testId}>
        {label}
      </button>
      {secondary}
      {note && <p className="text-center text-[12px] text-ink-muted">{note}</p>}
    </div>
  );
}

export function StepHead({ title, sub, eyebrow }: { title: string; sub?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6">
      {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
      <h1 className="h3 text-[28px] leading-[1.15] sm:text-[32px]">{title}</h1>
      {sub && <p className="mt-2 text-[15px] text-ink-muted">{sub}</p>}
    </div>
  );
}

export function PreviewNote({ children }: { children: ReactNode }) {
  return <p className="mt-6 rounded-xl border border-dashed border-line-strong px-3.5 py-2.5 text-[12px] leading-[1.5] text-ink-muted">{children}</p>;
}
