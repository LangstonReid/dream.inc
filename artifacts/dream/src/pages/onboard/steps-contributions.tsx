import { useEffect, useState } from 'react';
import { FileSearch, Plus, Quote, RotateCcw } from 'lucide-react';
import { OnboardFrame, PreviewNote, PrimaryBar, StepHead } from '@/components/attendee/onboard-frame';
import { ItemCard } from '@/components/attendee/item-card';
import { Dots } from '@/components/dream';
import { MIN_SOURCE_CHARS, approvedGives, inferContributions, sourceKeyOf, withIds } from '@/lib/attendee/contributions';
import { approvedStructureText, structureReady } from '@/lib/attendee/selection';
import { uid } from '@/lib/attendee/text';
import type { DraftGive } from '@/lib/attendee/types';
import { cn } from '@/lib/utils';
import type { StepProps } from './types';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function ContributionsStep({ draft, set, go, frame }: StepProps) {
  // Only the overview the attendee approved feeds suggestions, never the raw paste.
  const ready = structureReady(draft);
  const text = approvedStructureText(draft);
  const key = sourceKeyOf(text);
  const c = draft.contributions;
  const current = !!c && c.sourceKey === key;
  const [newId, setNewId] = useState<string | null>(null);
  const tooShort = !ready || text.length < MIN_SOURCE_CHARS;

  useEffect(() => {
    if (current || tooShort) return;
    let alive = true;
    (async () => {
      await wait(600);
      if (!alive) return;
      const out = inferContributions(text);
      set((d) => {
        const prev = d.contributions;
        // Keep what the attendee wrote or reworded themselves; drop stale machine suggestions.
        const manual = (prev?.items ?? []).filter((x) => (x.source === 'user_added' || (x.source === 'user_edited' && x.selected)) && x.text.trim());
        return { ...d, contributions: { sourceKey: key, items: [...withIds(out.items), ...manual], confirmedNone: false, replaced: !!prev && prev.items.some((x) => x.source === 'ai_draft'), stats: out.stats } };
      });
    })();
    return () => {
      alive = false;
    };
  }, [current, tooShort, key, text, set]);

  const patch = (id: string, fn: (x: DraftGive) => DraftGive) =>
    set((d) => (d.contributions ? { ...d, contributions: { ...d.contributions, items: d.contributions.items.map((x) => (x.id === id ? fn(x) : x)), confirmedNone: false } } : d));

  if (tooShort) {
    return (
      <OnboardFrame {...frame}>
        <StepHead title="Confirm your background first" sub="Suggestions are built only from the overview you approve, and we will not guess." />
        <div className="card-flat flex flex-col items-start gap-3 p-5" data-testid="panel-contrib-empty-source">
          <FileSearch size={22} className="text-accent" />
          <p className="text-[14px] text-ink-2">Check and approve your organized background, or add more text if it is too short.</p>
          <button type="button" className="btn btn-accent" onClick={() => go(draft.structure ? 'structure' : 'background')} data-testid="button-contrib-to-background">{draft.structure ? 'Review my overview' : 'Add background text'}</button>
        </div>
      </OnboardFrame>
    );
  }

  if (!current || !c) {
    return (
      <OnboardFrame {...frame}>
        <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-5 text-center" role="status" aria-live="polite">
          <Dots label="Reading your background" className="text-accent" />
          <h1 className="h3">Reading your background</h1>
          <p className="max-w-[36ch] text-[14px] text-ink-muted">Scanning {text.length.toLocaleString()} characters of your approved overview for roles, hands-on experience, and skills. This runs in your browser.</p>
        </div>
      </OnboardFrame>
    );
  }

  const approved = approvedGives(c.items);
  const generated = c.items.filter((x) => x.source !== 'user_added');
  const canGo = approved.length > 0 || c.confirmedNone;
  const s = c.stats;

  return (
    <OnboardFrame
      {...frame}
      footer={
        <PrimaryBar
          label={approved.length ? `Continue with ${approved.length} ${approved.length === 1 ? 'contribution' : 'contributions'}` : 'Continue'}
          onClick={() => go('how')}
          disabled={!canGo}
          note={!canGo ? 'Check at least one, add your own, or confirm you want to skip this for now.' : undefined}
        />
      }
    >
      <StepHead title="What you could offer here" sub="Suggested from the text you gave us. Uncheck anything inaccurate, edit the wording, or add your own." />
      <p className="mb-4 rounded-xl bg-paper-2 px-4 py-3 text-[13px] leading-[1.5] text-ink-2" data-testid="text-contrib-stats">
        Read {s.chars.toLocaleString()} characters of your approved overview across {s.lines} lines. Found {s.roleLines} role {s.roleLines === 1 ? 'line' : 'lines'}, {s.experienceLines} experience {s.experienceLines === 1 ? 'line' : 'lines'}, and {s.skillLines} skills {s.skillLines === 1 ? 'line' : 'lines'}.
      </p>
      {c.replaced && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-line bg-accent-soft/50 px-4 py-3 text-[13px] text-ink" role="status" data-testid="text-contrib-replaced">
          <RotateCcw size={15} className="mt-0.5 shrink-0 text-accent" />
          <span className="flex-1">Your approved overview changed, so earlier suggestions were replaced with fresh ones. Anything you added or reworded yourself was kept.</span>
          <button type="button" className="tlink" onClick={() => set((d) => (d.contributions ? { ...d, contributions: { ...d.contributions, replaced: false } } : d))}>OK</button>
        </div>
      )}

      {generated.length === 0 && (
        <div className="card-flat mb-4 flex flex-col items-start gap-3 p-5" data-testid="panel-contrib-none-found">
          <FileSearch size={22} className="text-accent" />
          <p className="text-[15px] font-medium text-ink">We could not find clear experience lines to suggest from.</p>
          <p className="text-[13px] text-ink-muted">This works best with job titles (for example "Head Nurse at Mercy Clinic"), lines that say what you did ("Led a team of 12"), or a "Skills:" line. Edit your text, or write your own below.</p>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => go('structure')} data-testid="button-contrib-edit-source">Edit my overview</button>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {c.items.map((x, i) => (
          <div key={x.id}>
            <ItemCard
              label="contribution"
              index={i}
              text={x.text}
              selected={x.selected}
              startEditing={x.id === newId}
              placeholder="e.g. Can walk someone through their first grant application"
              onToggle={() => patch(x.id, (y) => ({ ...y, selected: !y.selected }))}
              onSave={(t) => patch(x.id, (y) => ({ ...y, text: t, source: y.source === 'user_added' ? 'user_added' : 'user_edited' }))}
              onRemove={x.source === 'user_added' ? () => set((d) => (d.contributions ? { ...d, contributions: { ...d.contributions, items: d.contributions.items.filter((y) => y.id !== x.id) } } : d)) : undefined}
              testId={`card-contrib-${i}`}
            />
            {x.evidence ? (
              <p className={cn('mt-1.5 flex gap-2 px-4 text-[12px] leading-[1.45] text-ink-muted', !x.selected && 'opacity-60')} data-testid={`text-contrib-evidence-${i}`}>
                <Quote size={12} className="mt-0.5 shrink-0" /> <span>From your text: {x.evidence}</span>
              </p>
            ) : (
              <p className="mt-1.5 px-4 text-[12px] text-ink-muted">Added by you</p>
            )}
          </div>
        ))}
      </div>

      <button
        type="button"
        className="btn btn-outline mt-4"
        onClick={() => {
          const id = uid('g');
          setNewId(id);
          set((d) => (d.contributions ? { ...d, contributions: { ...d.contributions, items: [...d.contributions.items, { id, text: '', evidence: '', selected: true, source: 'user_added' }], confirmedNone: false } } : d));
        }}
        data-testid="button-add-contribution"
      >
        <Plus size={15} /> Add your own
      </button>

      {approved.length === 0 && (
        <label className="mt-5 flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-line px-4 py-3 text-[14px] text-ink-2">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 accent-[var(--accent)]"
            checked={c.confirmedNone}
            onChange={(e) => set((d) => (d.contributions ? { ...d, contributions: { ...d.contributions, confirmedNone: e.target.checked } } : d))}
            data-testid="checkbox-confirm-none"
          />
          <span>Continue without listing anything for now. You can add what you offer later from your profile.</span>
        </label>
      )}

      <PreviewNote>Preview: suggested by simple local rules in your browser that look for job titles, action lines, and skills lists in your text. This is not an AI model and can be wrong. Your links and file name are not used, and your links are not opened. Only the items you keep checked are saved to your profile. Your pasted text is never shown to matches.</PreviewNote>
    </OnboardFrame>
  );
}
