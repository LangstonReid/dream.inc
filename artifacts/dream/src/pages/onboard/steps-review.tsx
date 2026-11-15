import { useEffect, useRef, useState } from 'react';
import { Plus, RefreshCw, Star } from 'lucide-react';
import { OnboardFrame, PreviewNote, PrimaryBar, StepHead } from '@/components/attendee/onboard-frame';
import { ItemCard } from '@/components/attendee/item-card';
import { Dots } from '@/components/dream';
import { blankDreams, previewCoachingSynthesis, previewTypedSynthesis } from '@/lib/attendee/drafting';
import { hashKey, topicOf, uid } from '@/lib/attendee/text';
import type { Draft, DraftDream } from '@/lib/attendee/types';
import { cn } from '@/lib/utils';
import type { StepProps } from './types';
import { withTimeout } from './types';

function sourceKey(d: Draft) {
  return d.mode === 'coaching'
    ? hashKey(['c', d.coaching])
    : hashKey(['t', d.typed.map((t) => t.trim()), d.followups.questions.map((_, i) => [d.followups.dreams[i], d.followups.skipped[i] ? '' : d.followups.answers[i]?.trim() ?? ''])]);
}

function keepUserItems(prev: DraftDream[] | undefined): DraftDream[] {
  return (prev ?? []).filter((x) => x.source !== 'ai_draft' && x.text.trim()).map((x) => ({ ...x, selected: false }));
}

async function generate(d: Draft, variant: number) {
  if (d.mode === 'coaching') {
    try {
      return await withTimeout(previewCoachingSynthesis(d.coaching, variant));
    } catch {
      return await withTimeout(previewCoachingSynthesis(d.coaching, variant));
    }
  }
  const fu = d.followups.questions.map((q, i) => ({ q, a: d.followups.skipped[i] ? '' : d.followups.answers[i] ?? '', dream: d.followups.dreams[i] ?? -1 }));
  return withTimeout(previewTypedSynthesis(d.typed, fu));
}

export function DraftingStep({ draft, set, go, frame }: StepProps) {
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    let alive = true;
    const key = sourceKey(draft);
    if (draft.review && draft.review.sourceKey === key) {
      go('review', { replace: true });
      return;
    }
    generate(draft, 0)
      .then((out) => {
        if (!alive) return;
        set((d) => {
          const kept = keepUserItems(d.review?.dreams);
          const dreams = [...out.dreams, ...kept];
          return { ...d, review: { northStar: d.review && d.review.northStar && kept.length ? d.review.northStar : out.northStar, dreams, regenerations: d.review?.regenerations ?? 0, sourceKey: key, fallback: false } };
        });
        go('review', { replace: true });
      })
      .catch(() => {
        if (!alive) return;
        set((d) => ({ ...d, review: { northStar: d.review?.northStar ?? '', dreams: [...blankDreams(), ...keepUserItems(d.review?.dreams)], regenerations: d.review?.regenerations ?? 0, sourceKey: key, fallback: true } }));
        go('review', { replace: true });
      });
    return () => {
      alive = false;
      ran.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <OnboardFrame {...frame} onBack={undefined}>
      <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-5 text-center" role="status" aria-live="polite">
        <Dots label="Drafting your goals" className="text-accent" />
        <h1 className="h3">Drafting your goals</h1>
        <p className="max-w-[32ch] text-[14px] text-ink-muted">A preview draft built in your browser from your answers. You will edit it next.</p>
      </div>
    </OnboardFrame>
  );
}

export function ReviewStep({ draft, set, go, frame }: StepProps) {
  const [busy, setBusy] = useState(false);
  const [newId, setNewId] = useState<string | null>(null);
  const r = draft.review;
  if (!r) return null;
  const selected = r.dreams.filter((x) => x.selected);
  const valid = selected.length === 3 && selected.every((x) => x.text.trim()) && r.northStar.trim().length > 0;
  const canRegen = draft.mode === 'coaching' && r.regenerations < 2;

  const patchDream = (id: string, fn: (x: DraftDream) => DraftDream) =>
    set((d) => (d.review ? { ...d, review: { ...d.review, dreams: d.review.dreams.map((x) => (x.id === id ? fn(x) : x)) } } : d));

  const regen = async () => {
    setBusy(true);
    const variant = r.regenerations + 1;
    try {
      const out = await generate(draft, variant);
      set((d) => (d.review ? { ...d, review: { ...d.review, northStar: out.northStar, dreams: [...out.dreams, ...keepUserItems(d.review.dreams)], regenerations: variant, fallback: false } } : d));
    } catch {
      set((d) => (d.review ? { ...d, review: { ...d.review, regenerations: variant } } : d));
    }
    setBusy(false);
  };

  const helper = selected.length === 3 ? '3 of 3 selected' : selected.length > 3 ? `${selected.length} selected. Uncheck ${selected.length - 3} to keep your top 3.` : `Pick your top 3. ${selected.length} of 3 selected.`;

  return (
    <OnboardFrame {...frame} footer={<PrimaryBar label="Continue" onClick={() => go('background')} disabled={!valid || busy} note={<span aria-live="polite">{helper}</span>} />}>
      <StepHead title={r.fallback ? "Let's write these together" : "Here's what we heard"} sub={r.fallback ? 'Write your North Star and three dreams in your own words.' : 'Edit anything that is off. Keep exactly three dreams.'} />
      <section className="rounded-[20px] bg-accent p-5 text-accent-foreground" aria-labelledby="ns-label">
        <p id="ns-label" className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] opacity-85"><Star size={13} /> North Star</p>
        <label htmlFor="north-star" className="sr-only">North Star</label>
        <textarea
          id="north-star"
          rows={2}
          className="mt-2 w-full resize-none rounded-xl border border-white/25 bg-white/10 px-3 py-2 font-display text-[21px] leading-[1.3] text-accent-foreground placeholder:text-white/60 focus:outline-none focus:ring-2 focus:ring-white/70"
          value={r.northStar}
          placeholder="The one goal you are moving toward right now"
          onChange={(e) => set((d) => (d.review ? { ...d, review: { ...d.review, northStar: e.target.value } } : d))}
          data-testid="input-north-star"
        />
        {!r.northStar.trim() && <p className="mt-1 text-[12px] opacity-90">Write one sentence here.</p>}
      </section>

      <div className="mt-6 flex items-baseline justify-between">
        <h2 className="eyebrow">Your dreams</h2>
        <span className={cn('text-[13px]', selected.length === 3 ? 'text-success' : 'text-ink-muted')} data-testid="text-selected-count">{helper}</span>
      </div>
      {busy ? (
        <div className="mt-3 flex flex-col gap-3" aria-busy>
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-[76px] animate-pulse rounded-[20px] bg-paper-3" />)}
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-3">
          {r.dreams.map((x, i) => (
            <div key={x.id}>
            {x.dreamIndex !== undefined && <p className="eyebrow mb-1.5" data-testid={`text-dream-origin-${i}`}>From Dream {x.dreamIndex + 1}</p>}
            <ItemCard
              key={x.id}
              label="dream"
              index={i}
              text={x.text}
              selected={x.selected}
              startEditing={x.id === newId}
              placeholder="One specific thing someone here could help with"
              onToggle={() => patchDream(x.id, (y) => ({ ...y, selected: !y.selected }))}
              onSave={(t) => patchDream(x.id, (y) => ({ ...y, text: t, category: topicOf(t), source: y.source === 'user_added' ? 'user_added' : 'user_edited' }))}
              onRemove={x.source === 'user_added' ? () => set((d) => (d.review ? { ...d, review: { ...d.review, dreams: d.review.dreams.filter((y) => y.id !== x.id) } } : d)) : undefined}
              testId={`card-dream-${i}`}
            />
            </div>
          ))}
        </div>
      )}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => {
            const id = uid('d');
            setNewId(id);
            set((d) => (d.review ? { ...d, review: { ...d.review, dreams: [...d.review.dreams, { id, text: '', category: 'general', source: 'user_added', selected: (d.review.dreams.filter((y) => y.selected).length < 3) }] } } : d));
          }}
          data-testid="button-add-dream"
        >
          <Plus size={15} /> Add your own
        </button>
        {draft.mode === 'coaching' && (
          <button type="button" className="btn btn-ghost" disabled={!canRegen || busy} onClick={regen} data-testid="button-regenerate">
            <RefreshCw size={15} className={cn(busy && 'animate-spin')} /> Not quite right? Try again
            <span className="text-[12px] text-ink-muted">({2 - r.regenerations} left)</span>
          </button>
        )}
      </div>
      <PreviewNote>Preview draft: written in your browser by simple local rules from your own answers, not by an AI model. In your-own-words mode each card refines one of your three dreams with only that dream's follow-up answers. Nothing leaves this device.</PreviewNote>
    </OnboardFrame>
  );
}
