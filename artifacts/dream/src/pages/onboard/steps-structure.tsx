import { useEffect, useState } from 'react';
import { AlertCircle, FileSearch, Info, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { OnboardFrame, PreviewNote, PrimaryBar, StepHead } from '@/components/attendee/onboard-frame';
import { MIN_SOURCE_CHARS, sourceKeyOf } from '@/lib/attendee/contributions';
import { SPLIT_OVER_CHARS, organize, structureProblem } from '@/lib/attendee/structure';
import { uid } from '@/lib/attendee/text';
import type { StructureSection } from '@/lib/attendee/types';
import { cn } from '@/lib/utils';
import type { StepProps } from './types';

function Grow({ value, onChange, className, label, placeholder, testId }: { value: string; onChange: (v: string) => void; className?: string; label: string; placeholder?: string; testId: string }) {
  return (
    <div className="grid w-full [&>*]:[grid-area:1/1]">
      <span aria-hidden className={cn('invisible whitespace-pre-wrap break-words', className)}>{value + ' '}</span>
      <textarea
        aria-label={label}
        rows={1}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={cn('resize-none overflow-hidden bg-transparent focus:outline-none', className)}
        data-testid={testId}
      />
    </div>
  );
}

export function StructureStep({ draft, set, go, frame }: StepProps) {
  const raw = draft.sourceText ?? '';
  const key = sourceKeyOf(raw);
  const s = draft.structure;
  const tooShort = raw.trim().length < MIN_SOURCE_CHARS;
  const changed = !!s && s.sourceKey !== key;
  const conflict = changed && s.edited;
  const [confirmRebuild, setConfirmRebuild] = useState(false);
  const [newSec, setNewSec] = useState<string | null>(null);

  // Controls sit above long content, so take the attendee straight to a section they just added.
  useEffect(() => {
    if (!newSec) return;
    const el = document.querySelector<HTMLElement>(`[data-section-id="${newSec}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.querySelector<HTMLTextAreaElement>('textarea')?.focus({ preventScroll: true });
    setNewSec(null);
  }, [newSec, s?.sections]);

  // Build once for new text. If the text changed and the attendee never edited the overview, rebuild it
  // (with a notice). If they did edit it, wait for their decision instead of overwriting.
  useEffect(() => {
    if (tooShort) return;
    if (!s || (changed && !s.edited)) {
      const hadOne = !!s;
      set((d) => ({ ...d, structure: { sourceKey: sourceKeyOf(d.sourceText ?? ''), sections: organize(d.sourceText ?? ''), approved: false, edited: false, rebuilt: hadOne } }));
    }
  }, [tooShort, s, changed, set]);

  const patch = (fn: (x: StructureSection[]) => StructureSection[]) =>
    set((d) => (d.structure ? { ...d, structure: { ...d.structure, sections: fn(d.structure.sections), edited: true, approved: false } } : d));
  const rebuild = () => {
    setConfirmRebuild(false);
    set((d) => ({ ...d, structure: { sourceKey: sourceKeyOf(d.sourceText ?? ''), sections: organize(d.sourceText ?? ''), approved: false, edited: false, rebuilt: false } }));
  };

  if (tooShort) {
    return (
      <OnboardFrame {...frame}>
        <StepHead title="We need your background text first" sub="There is not enough pasted or extracted text to organize." />
        <div className="card-flat flex flex-col items-start gap-3 p-5" data-testid="panel-structure-empty-source">
          <FileSearch size={22} className="text-accent" />
          <p className="text-[14px] text-ink-2">Go back and paste your LinkedIn or resume text, or upload a PDF or DOCX we can read on this device.</p>
          <button type="button" className="btn btn-accent" onClick={() => go('background')} data-testid="button-structure-to-background">Add background text</button>
        </div>
      </OnboardFrame>
    );
  }

  if (!s || (changed && !s.edited)) {
    return (
      <OnboardFrame {...frame}>
        <div className="flex flex-col gap-3" aria-busy>
          {[0, 1, 2].map((i) => <div key={i} className="h-[120px] animate-pulse rounded-[20px] bg-paper-3" />)}
        </div>
      </OnboardFrame>
    );
  }

  const problem = conflict ? 'Choose what to do with your edited overview first.' : structureProblem(s.sections);
  const points = s.sections.reduce((n, x) => n + x.items.length, 0);

  return (
    <OnboardFrame
      {...frame}
      footer={
        <PrimaryBar
          label="Looks right, continue"
          onClick={() => {
            set((d) => (d.structure ? { ...d, structure: { ...d.structure, approved: true, rebuilt: false } } : d));
            go('links');
          }}
          disabled={!!problem}
          note={problem ?? undefined}
          testId="button-approve-structure"
        />
      }
    >
      <StepHead title="Here is your background, organized" sub="We sorted your own words into sections. Rename a section, fix a point, or delete anything you would rather not use." />

      <p className="mb-4 flex gap-2.5 rounded-xl bg-paper-2 px-4 py-3 text-[13px] leading-[1.5] text-ink-2" data-testid="text-structure-explainer">
        <Info size={15} className="mt-0.5 shrink-0 text-accent" />
        <span>Sorted on this device by simple rules, not by AI, and nothing was checked for accuracy. Every line you gave us is placed somewhere, word for word: {points} points in {s.sections.length} sections. Anything we could not place confidently is under Other details. Paragraphs longer than {SPLIT_OVER_CHARS} characters are split at sentence breaks.</span>
      </p>

      {s.rebuilt && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-line bg-accent-soft/50 px-4 py-3 text-[13px] text-ink" role="status" data-testid="text-structure-rebuilt">
          <RotateCcw size={15} className="mt-0.5 shrink-0 text-accent" />
          <span className="flex-1">Your pasted text changed, so this overview was rebuilt from the new text. Please check it again.</span>
          <button type="button" className="icon-btn h-8 w-8 border-transparent" aria-label="Dismiss" onClick={() => set((d) => (d.structure ? { ...d, structure: { ...d.structure, rebuilt: false } } : d))}><X size={14} /></button>
        </div>
      )}

      {conflict && (
        <div className="mb-4 rounded-[20px] border border-[#9a2a20]/40 bg-paper-2 p-4" role="alert" data-testid="panel-structure-conflict">
          <p className="flex gap-2 text-[14px] font-medium text-ink"><AlertCircle size={16} className="mt-0.5 shrink-0 text-[#9a2a20]" /> Your pasted text changed after you edited this overview.</p>
          <p className="mt-1 text-[13px] text-ink-muted">We did not replace your edits. Rebuild from the new text (your edits here are lost), or keep your edited version and check it again.</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <button type="button" className="btn btn-accent btn-sm" onClick={rebuild} data-testid="button-structure-rebuild-new">Rebuild from new text</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => set((d) => (d.structure ? { ...d, structure: { ...d.structure, sourceKey: sourceKeyOf(d.sourceText ?? ''), approved: false } } : d))} data-testid="button-structure-keep-edits">Keep my edited version</button>
          </div>
        </div>
      )}

      <details className="mb-4 rounded-xl border border-line bg-paper-2 px-4 py-3" data-testid="details-original-text">
        <summary className="cursor-pointer text-[14px] font-medium text-ink">See the original text you pasted ({raw.trim().length.toLocaleString()} characters)</summary>
        <pre className="mt-3 max-h-[320px] overflow-auto whitespace-pre-wrap break-words font-mono text-[12px] leading-[1.55] text-ink-2">{raw}</pre>
      </details>

      <div className="mb-3"><PreviewNote>Private. This overview and your original text stay in this browser and are never shown on your profile or to matches. Suggestions for what you can offer, on the next pages, are built only from the version you approve here.</PreviewNote></div>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button type="button" className="btn btn-outline" onClick={() => { const id = uid('sec'); setNewSec(id); patch((list) => [...list, { id, title: '', items: [{ id: uid('pt'), text: '' }] }]); }} data-testid="button-add-section"><Plus size={15} /> Add a section</button>
        <button type="button" className="btn btn-ghost" onClick={() => go('background')} data-testid="button-structure-edit-source">Edit my pasted text</button>
        {!conflict && (confirmRebuild ? (
          <span className="flex items-center gap-2 rounded-full bg-paper-2 px-3 text-[13px] text-ink-2" role="alert">
            Replace your edits?
            <button type="button" className="btn btn-accent btn-sm" onClick={rebuild} data-testid="button-structure-rebuild-confirm">Rebuild</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmRebuild(false)}>Cancel</button>
          </span>
        ) : (
          <button type="button" className="btn btn-ghost" onClick={() => (s.edited ? setConfirmRebuild(true) : rebuild())} data-testid="button-structure-rebuild"><RotateCcw size={15} /> Rebuild from my text</button>
        ))}
      </div>

      <article className="card overflow-hidden" aria-label="Your organized background" data-testid="panel-structure">
        {s.sections.length === 0 && (
          <div className="p-6 text-center text-[14px] text-ink-muted" data-testid="text-structure-empty">No sections left. Add one above, or rebuild from your text.</div>
        )}
        {s.sections.map((sec, si) => (
          <section key={sec.id} data-section-id={sec.id} className={cn('px-5 py-5 sm:px-7', si > 0 && 'border-t border-line')} data-testid={`section-structure-${si}`}>
            <div className="flex items-start gap-2">
              <Grow
                value={sec.title}
                label={`Section ${si + 1} title`}
                placeholder="Section title"
                onChange={(v) => patch((list) => list.map((x) => (x.id === sec.id ? { ...x, title: v } : x)))}
                className={cn('font-display text-[22px] leading-[1.2] tracking-[-0.015em] text-ink', !sec.title.trim() && 'rounded-lg ring-1 ring-[#9a2a20]/50')}
                testId={`input-section-title-${si}`}
              />
              <button type="button" className="icon-btn h-9 w-9 border-transparent text-ink-muted" onClick={() => patch((list) => list.filter((x) => x.id !== sec.id))} aria-label={`Remove section ${sec.title || si + 1}`} data-testid={`button-remove-section-${si}`}><Trash2 size={15} /></button>
            </div>
            <ul className="mt-2 flex flex-col">
              {sec.items.map((it, ii) => (
                <li key={it.id} className="group flex items-start gap-3 rounded-lg py-1 focus-within:bg-paper-2">
                  <span aria-hidden className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <Grow
                    value={it.text}
                    label={`${sec.title || 'Section'} point ${ii + 1}`}
                    placeholder="Write a point"
                    onChange={(v) => patch((list) => list.map((x) => (x.id === sec.id ? { ...x, items: x.items.map((y) => (y.id === it.id ? { ...y, text: v } : y)) } : x)))}
                    className="text-[15px] leading-[1.55] text-ink-2"
                    testId={`input-point-${si}-${ii}`}
                  />
                  <button type="button" className="icon-btn h-8 w-8 shrink-0 border-transparent text-ink-muted opacity-70 group-hover:opacity-100" onClick={() => patch((list) => list.map((x) => (x.id === sec.id ? { ...x, items: x.items.filter((y) => y.id !== it.id) } : x)))} aria-label={`Remove point ${ii + 1}`} data-testid={`button-remove-point-${si}-${ii}`}><X size={14} /></button>
                </li>
              ))}
            </ul>
            <button type="button" className="tlink mt-2 inline-flex items-center gap-1.5 text-[13px]" onClick={() => patch((list) => list.map((x) => (x.id === sec.id ? { ...x, items: [...x.items, { id: uid('pt'), text: '' }] } : x)))} data-testid={`button-add-point-${si}`}>
              <Plus size={13} /> Add a point
            </button>
          </section>
        ))}
      </article>

    </OnboardFrame>
  );
}
