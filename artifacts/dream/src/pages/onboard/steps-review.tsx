import { demoMode } from '@/lib/runtime-mode';
import { Link } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { Info, Plus, RefreshCw, Star, X } from 'lucide-react';
import { OnboardFrame, PrimaryBar, StepHead } from '@/components/attendee/onboard-frame';
import { ItemCard } from '@/components/attendee/item-card';
import { Dots } from '@/components/dream';
import { blankDreams, previewCoachingSynthesis, previewTypedSynthesis } from '@/lib/attendee/drafting';
import { hashKey, topicOf, uid } from '@/lib/attendee/text';
import { MAX_DREAMS, MIN_DREAMS, selectionState } from '@/lib/attendee/selection';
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
  // Keeps the attendee's own cards and whatever they explicitly checked or unchecked.
  return (prev ?? []).filter((x) => x.source !== 'ai_draft' && x.text.trim());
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
          return { ...d, review: { northStar: d.review && d.review.northStar && kept.length ? d.review.northStar : out.northStar, dreams, regenerations: d.review?.regenerations ?? 0, sourceKey: key, fallback: false, selectionPolicy: 2 } };
        });
        go('review', { replace: true });
      })
      .catch(() => {
        if (!alive) return;
        set((d) => ({ ...d, review: { northStar: d.review?.northStar ?? '', dreams: [...blankDreams(), ...keepUserItems(d.review?.dreams)], regenerations: d.review?.regenerations ?? 0, sourceKey: key, fallback: true, selectionPolicy: 2 } }));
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
  const st = selectionState(r);
  const canRegen = draft.mode === 'coaching' && r.regenerations < 2;

  const patchDream = (id: string, fn: (x: DraftDream) => DraftDream) =>
    set((d) => (d.review ? { ...d, review: { ...d.review, dreams: d.review.dreams.map((x) => (x.id === id ? fn(x) : x)) } } : d));

  const regen = async () => {
    setBusy(true);
    const variant = r.regenerations + 1;
    try {
      const out = await generate(draft, variant);
      set((d) => (d.review ? { ...d, review: { ...d.review, northStar: out.northStar, dreams: [...out.dreams, ...keepUserItems(d.review.dreams)], regenerations: variant, fallback: false, selectionPolicy: 2 } } : d));
    } catch {
      set((d) => (d.review ? { ...d, review: { ...d.review, regenerations: variant } } : d));
    }
    setBusy(false);
  };

  const toneClass = st.tone === 'ok' ? 'text-success' : st.tone === 'under' ? 'text-ink-2' : 'text-[#9a2a20]';

  return (
    <OnboardFrame
      {...frame}
      footer={
        <PrimaryBar
          label={st.valid ? `Continue with ${st.count} dreams` : 'Continue'}
          onClick={() => go('background')}
          disabled={!st.valid || busy}
          note={<span aria-live="polite" className={cn(!st.valid && st.tone !== 'under' && 'text-[#9a2a20]')} data-testid="text-continue-hint">{st.message}</span>}
        />
      }
    >
      <StepHead title={r.fallback ? "Let's write these together" : "Here's what we heard"} sub={r.fallback ? 'Write your main goal, then pick your 3 Dreams in your own words.' : 'These are suggestions from your answers. Nothing is chosen for you.'} />

      {r.policyNotice && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-line bg-accent-soft/50 px-4 py-3 text-[13px] text-ink" role="status" data-testid="text-selection-policy-notice">
          <Info size={15} className="mt-0.5 shrink-0 text-accent" />
          <span className="flex-1">We changed how this step works: pick your 3 Dreams yourself. Your earlier checks were cleared, and every word you wrote or edited is still here.</span>
          <button type="button" className="icon-btn h-8 w-8 border-transparent" aria-label="Dismiss notice" onClick={() => set((d) => (d.review ? { ...d, review: { ...d.review, policyNotice: false } } : d))} data-testid="button-dismiss-policy-notice"><X size={14} /></button>
        </div>
      )}

      <section className="rounded-[20px] bg-accent p-5 text-accent-foreground" aria-labelledby="ns-label">
        <p id="ns-label" className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] opacity-85"><Star size={13} /> Your main goal</p>
        <label htmlFor="north-star" className="sr-only">Your main goal</label>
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

      <section className="mt-6 rounded-[20px] border border-line bg-surface p-5" aria-labelledby="pick-title" data-testid="panel-selection">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="pick-title" className="font-display text-[22px] leading-[1.2] text-ink">Pick your 3 Dreams</h2>
            <p className="mt-1.5 text-[14px] leading-[1.5] text-ink-muted">You decide what people here help you with. Check the ones that matter most right now, edit any wording, or add your own.</p>
          </div>
          <p className="shrink-0 text-right" aria-live="polite">
            <span className={cn('block font-display text-[34px] leading-none tabular-nums', toneClass)} data-testid="text-selected-count">{st.count}</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">selected</span>
          </p>
        </div>
        <div className="mt-4 flex items-center gap-1.5" aria-hidden>
          {Array.from({ length: Math.max(MAX_DREAMS, st.count) }, (_, i) => (
            <span
              key={i}
              className={cn(
                'h-1.5 flex-1 rounded-full transition-colors duration-300',
                i < st.count ? (i >= MAX_DREAMS ? 'bg-[#9a2a20]' : st.tone === 'over' ? 'bg-[#9a2a20]/60' : 'bg-accent') : i < MIN_DREAMS ? 'bg-line-strong/40' : 'bg-paper-3',
              )}
            />
          ))}
        </div>
        <p className={cn('mt-2.5 text-[13px]', toneClass)} data-testid="text-selection-status">{st.message}</p>
      </section>

      {busy ? (
        <div className="mt-4 flex flex-col gap-3" aria-busy>
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-[76px] animate-pulse rounded-[20px] bg-paper-3" />)}
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3" data-tour={demoMode?'guide-review-dreams':undefined}>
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
            set((d) => (d.review ? { ...d, review: { ...d.review, dreams: [...d.review.dreams, { id, text: '', category: 'general', source: 'user_added', selected: false }] } } : d));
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
      <p className="mt-2 text-[12px] text-ink-muted">New cards start unchecked. Check them once they say what you mean.</p>
      {demoMode && new URLSearchParams(window.location.search).get('tour') === 'review' && (
        <Link to={`/onboard?e=${encodeURIComponent(draft.eventId)}&tour=gives`} className="tlink mt-4 inline-block text-[14px]" data-tour="guide-go-gives" data-testid="link-demo-gives">Demo: see her Gives</Link>
      )}
    </OnboardFrame>
  );
}
