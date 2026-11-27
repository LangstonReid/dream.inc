import { useEffect, useState } from 'react';
import { colivingDemo, demoMode } from '@/lib/runtime-mode';
import { Link } from 'react-router-dom';
import { FileSearch, Plus, Quote, RotateCcw } from 'lucide-react';
import { OnboardFrame, PreviewNote, PrimaryBar, StepHead } from '@/components/attendee/onboard-frame';
import { ItemCard } from '@/components/attendee/item-card';
import { Dots } from '@/components/dream';
import { MIN_SOURCE_CHARS, approvedGives, inferContributions, sourceKeyOf, withIds } from '@/lib/attendee/contributions';
import { MIN_GIVES, approvedStructureText, givesState, structureReady } from '@/lib/attendee/selection';
import { isEverydayGive, withEverydayGives } from '@/lib/attendee/resident-coaching';
import { uid } from '@/lib/attendee/text';
import type { DraftGive } from '@/lib/attendee/types';
import { cn } from '@/lib/utils';
import type { StepProps } from './types';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function ContributionsStep({ draft, set, go, frame, ev }: StepProps) {
  const walkthrough=demoMode&&new URLSearchParams(window.location.search).get('tour')==='gives';
  // Only the overview the attendee approved feeds suggestions, never the raw paste.
  const ready = structureReady(draft);
  const text = approvedStructureText(draft);
  const key = sourceKeyOf(text);
  const c = draft.contributions;
  const current = !!c && c.sourceKey === key;
  const hasEveryday = c?.items.some(x => isEverydayGive(x.id)) ?? false;
  const [newId, setNewId] = useState<string | null>(null);
  const tooShort = !ready || text.length < MIN_SOURCE_CHARS;

  useEffect(() => {
    if (walkthrough || tooShort || (current && hasEveryday)) return;
    if (current) {
      set(d => d.contributions ? { ...d, contributions: { ...d.contributions,
        items: withEverydayGives(d.contributions.items, ev.kind) } } : d);
      return;
    }
    let alive = true;
    (async () => {
      await wait(600);
      if (!alive) return;
      const out = inferContributions(text);
      set((d) => {
        const prev = d.contributions;
        // Keep what the attendee wrote or reworded themselves; drop stale machine suggestions.
        const manual = (prev?.items ?? []).filter((x) => (isEverydayGive(x.id) || x.source === 'user_added' || (x.source === 'user_edited' && x.selected)) && x.text.trim());
        return { ...d, contributions: { sourceKey: key, items: withEverydayGives([...withIds(out.items), ...manual], ev.kind),
          replaced: !!prev && prev.items.some((x) => x.source === 'ai_draft' && !isEverydayGive(x.id)), stats: out.stats } };
      });
    })();
    return () => {
      alive = false;
    };
  }, [walkthrough,current, hasEveryday, tooShort, key, text, set, ev.kind]);

  const patch = (id: string, fn: (x: DraftGive) => DraftGive) =>
    set((d) => (d.contributions ? { ...d, contributions: { ...d.contributions, items: d.contributions.items.map((x) => (x.id === id ? fn(x) : x))} } : d));

  if (tooShort) {
    return (
      <OnboardFrame {...frame}>
        <StepHead title="Confirm your background first" sub="Suggestions are built only from the overview you approve, and we will not guess." />
        <div className="card-flat flex flex-col items-start gap-3 p-5" data-testid="panel-contrib-empty-source">
          <FileSearch size={22} className="text-accent" />
          <p className="text-[14px] text-ink-2">Check and approve your {colivingDemo?'organised':'organized'} background, or add more text if it is too short.</p>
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
  const backgroundItems = c.items.filter((x) => x.source !== 'user_added' && !isEverydayGive(x.id));
  const g = givesState(c.items);
  const s = c.stats;

  return (
    <OnboardFrame
      {...frame}
      footer={
        <PrimaryBar
          label={g.valid ? walkthrough?'Keep my 3 Gives':`Continue with ${approved.length} contributions` : 'Continue'}
          onClick={() => go('how')}
          disabled={!g.valid}
          note={!g.valid ? g.message : undefined}
        />
      }
    >
      <StepHead title={walkthrough?'Your three Gives':'What you could offer here'} sub={walkthrough?'These are Maya’s offers. She can keep them or change the wording before continuing.':'Pick what you can actually offer. Choose an everyday example or a suggestion from your background, edit the wording, or add your own.'} />
      <div className={cn('mb-4 rounded-2xl border p-4', g.valid ? 'border-line bg-accent-soft/60' : 'border-accent/40 bg-surface')} role="status" aria-live="polite" data-testid="panel-gives-minimum">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[15px] font-medium text-ink">Pick your 3 Gives</p>
          <p className="shrink-0 font-mono text-[13px] text-ink-2" data-testid="text-gives-count">{g.count} / {MIN_GIVES}</p>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper-3" aria-hidden><div className="h-full origin-left rounded-full bg-accent transition-transform duration-500" style={{ transform: `scaleX(${Math.min(1, g.count / MIN_GIVES)})` }} /></div>
        <p className="mt-2 text-[13px] text-ink-2" data-testid="text-gives-remaining">{g.valid ? `${g.count} checked. Add as many more as you like.` : `${g.remaining} more needed. Check a suggestion below or use Add your own.`}</p>
      </div>
      {!walkthrough&&<p className="mb-4 rounded-xl bg-paper-2 px-4 py-3 text-[13px] leading-[1.5] text-ink-2" data-testid="text-contrib-stats">
        Read {s.chars.toLocaleString()} characters of your approved overview across {s.lines} lines. Found {s.roleLines} role {s.roleLines === 1 ? 'line' : 'lines'}, {s.experienceLines} experience {s.experienceLines === 1 ? 'line' : 'lines'}, and {s.skillLines} skills {s.skillLines === 1 ? 'line' : 'lines'}.
      </p>}
      {c.replaced && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-line bg-accent-soft/50 px-4 py-3 text-[13px] text-ink" role="status" data-testid="text-contrib-replaced">
          <RotateCcw size={15} className="mt-0.5 shrink-0 text-accent" />
          <span className="flex-1">Your approved overview changed, so earlier suggestions were replaced with fresh ones. Anything you added or reworded yourself was kept.</span>
          <button type="button" className="tlink" onClick={() => set((d) => (d.contributions ? { ...d, contributions: { ...d.contributions, replaced: false } } : d))}>OK</button>
        </div>
      )}

      {!walkthrough&&backgroundItems.length === 0 && (
        <div className="card-flat mb-4 flex flex-col items-start gap-3 p-5" data-testid="panel-contrib-none-found">
          <FileSearch size={22} className="text-accent" />
          <p className="text-[15px] font-medium text-ink">We could not find clear experience lines to suggest from.</p>
          <p className="text-[13px] text-ink-muted">This works best with job titles (for example "Head Nurse at Mercy Clinic"), lines that say what you did ("Led a team of 12"), or a "Skills:" line. Edit your text, or write your own below.</p>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => go('structure')} data-testid="button-contrib-edit-source">Edit my overview</button>
        </div>
      )}

      <div className="flex flex-col gap-3" data-tour={walkthrough?'guide-gives':undefined} data-guide-card={walkthrough?'gives-review':undefined}>
        {c.items.map((x, i) => (
          <div key={x.id} data-guide-anchor={walkthrough&&i===0?'true':undefined}>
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
          set((d) => (d.contributions ? { ...d, contributions: { ...d.contributions, items: [...d.contributions.items, { id, text: '', evidence: '', selected: true, source: 'user_added' }]} } : d));
        }}
        data-testid="button-add-contribution"
      >
        <Plus size={15} /> Add your own
      </button>
      {walkthrough && <Link to={colivingDemo ? '/matches/cg-e1-maya-portfolio' : '/matches'} className="tlink mt-4 block text-[14px]" data-tour="guide-go-matches" data-testid="link-demo-matches">Demo: see her matches</Link>}

      {!walkthrough&&<PreviewNote>Preview: suggested by simple local rules in your browser that look for job titles, action lines, and skills lists in your text. These suggestions can be wrong. Your links and file name are not used, and your links are not opened. Only the items you keep checked are saved to your profile. Your pasted text is never shown to matches.</PreviewNote>}
    </OnboardFrame>
  );
}
