import { useState } from 'react';
import { ArrowRight, MessageSquareText, MousePointerClick } from 'lucide-react';
import { OnboardFrame, PreviewNote, PrimaryBar, StepHead } from '@/components/attendee/onboard-frame';
import { VoiceField } from '@/components/attendee/voice-field';
import { Dots } from '@/components/dream';
import { dreamKey, previewFollowups, type DreamQuestion } from '@/lib/attendee/drafting';
import { logFunnel } from '@/lib/attendee/funnel';
import { hashKey } from '@/lib/attendee/text';
import type { OnboardMode } from '@/lib/attendee/types';
import type { StepProps } from './types';
import { withTimeout } from './types';

export function ModeStep({ draft, set, go, frame, ev }: StepProps) {
  const pick = (mode: OnboardMode) => {
    set((d) => ({ ...d, mode }));
    logFunnel({ eventId: ev.id, session: draft.id, type: 'mode', screen: 'mode', mode });
    go(mode === 'typed' ? 'typed' : 'coach-1');
  };
  const cards: { mode: OnboardMode; title: string; body: string; Icon: typeof MessageSquareText }[] = [
    { mode: 'typed', title: 'Tell us in your own words', body: "Type or talk through what you want. We'll ask a couple of follow-ups.", Icon: MessageSquareText },
    { mode: 'coaching', title: 'Let us help you figure it out', body: "Answer a few quick taps and we'll draft your goals for you to edit.", Icon: MousePointerClick },
  ];
  return (
    <OnboardFrame {...frame}>
      <StepHead title="What are you shooting for?" sub="Pick whichever is easier. Both take about 2 minutes." />
      <div className="flex flex-col gap-3">
        {cards.map(({ mode, title, body, Icon }) => (
          <button
            key={mode}
            type="button"
            onClick={() => pick(mode)}
            className="card group flex min-h-[120px] items-start gap-4 p-5 text-left transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-accent data-[on=true]:border-accent"
            data-on={draft.mode === mode ? 'true' : 'false'}
            data-testid={`card-mode-${mode}`}
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent"><Icon size={20} /></span>
            <span className="flex-1">
              <span className="block font-display text-[22px] leading-[1.2] text-ink">{title}</span>
              <span className="mt-1.5 block text-[14px] text-ink-muted">{body}</span>
              {draft.mode === mode && <span className="mt-2 block text-[12px] text-accent">Your answers here are saved</span>}
            </span>
            <ArrowRight size={18} className="mt-1 text-ink-muted transition-transform group-hover:translate-x-0.5" />
          </button>
        ))}
      </div>
    </OnboardFrame>
  );
}

const FIELDS = [
  { label: 'Dream 1: What are you most aiming for right now?', placeholder: "e.g. Land my first 10 paying clients for my design studio." },
  { label: 'Dream 2: What else are you most aiming for?', placeholder: 'e.g. Move from bedside nursing into a clinical informatics role.' },
  { label: 'Dream 3: One more thing you are most aiming for', placeholder: 'e.g. Finish and self-publish the short story collection I started last year.' },
];

const MIN = 15;

export function typedIssues(typed: [string, string, string]): string | null {
  const short = typed.findIndex((t) => t.trim().length < MIN);
  if (short >= 0) return `Dream ${short + 1} needs a little more: ${MIN - typed[short].trim().length} more characters.`;
  const keys = typed.map(dreamKey);
  for (let i = 1; i < 3; i++) {
    const j = keys.indexOf(keys[i]);
    if (j < i) return `Dream ${i + 1} matches Dream ${j + 1}. Make each one a different dream.`;
  }
  return null;
}

function LegacyNotice({ draft, set }: Pick<StepProps, 'draft' | 'set'>) {
  const legacy = draft.legacyTyped ?? [];
  if (!legacy.length) return null;
  const drop = (i: number) => set((d) => ({ ...d, legacyTyped: (d.legacyTyped ?? []).filter((_, j) => j !== i) }));
  const into = (i: number, slot: number) =>
    set((d) => {
      const text = (d.legacyTyped ?? [])[i]?.text ?? '';
      const typed = d.typed.map((t, j) => (j === slot ? (t.trim() ? `${t.trim()} ${text}` : text) : t)) as [string, string, string];
      return { ...d, typed, legacyTyped: (d.legacyTyped ?? []).filter((_, j) => j !== i) };
    });
  return (
    <div className="mb-6 rounded-2xl border border-dashed border-line-strong bg-paper-2 p-4" data-testid="panel-legacy-typed">
      <p className="text-[14px] font-medium text-ink">Saved from your earlier session</p>
      <p className="mt-1 text-[13px] text-ink-muted">We now ask for three separate dreams. Earlier you answered different questions about your first goal, so these are kept here rather than treated as new dreams. Move them where they fit, or let them go.</p>
      <ul className="mt-3 flex flex-col gap-3">
        {legacy.map((l, i) => (
          <li key={`${l.label}-${i}`} className="rounded-xl bg-card-surface p-3">
            <p className="eyebrow">{l.label}</p>
            <p className="mt-1 text-[14px] text-ink" data-testid={`text-legacy-${i}`}>{l.text}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => into(i, 0)} data-testid={`button-legacy-to-1-${i}`}>Add to Dream 1</button>
              {[1, 2].filter((s) => !draft.typed[s].trim()).slice(0, 1).map((s) => (
                <button key={s} type="button" className="btn btn-outline btn-sm" onClick={() => into(i, s)} data-testid={`button-legacy-to-${s + 1}-${i}`}>Use as Dream {s + 1}</button>
              ))}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => drop(i)} data-testid={`button-legacy-discard-${i}`}>Discard</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TypedStep({ draft, set, go, frame }: StepProps) {
  const [busy, setBusy] = useState(false);
  const issue = typedIssues(draft.typed);
  const next = async () => {
    const key = hashKey(['v2', draft.typed.map((t) => t.trim())]);
    if (draft.followups.sourceKey === key) {
      go(draft.followups.questions.length ? 'followups' : 'drafting');
      return;
    }
    setBusy(true);
    let qs: DreamQuestion[] = [];
    try {
      qs = await withTimeout(previewFollowups(draft.typed));
    } catch {
      qs = [];
    }
    setBusy(false);
    set((d) => {
      const answers = qs.map(({ dream, q }) => {
        const i = d.followups.questions.findIndex((x, j) => x === q && d.followups.dreams[j] === dream);
        return i >= 0 ? d.followups.answers[i] ?? '' : '';
      });
      return { ...d, followups: { questions: qs.map((x) => x.q), dreams: qs.map((x) => x.dream), answers, skipped: qs.map(() => false), index: 0, sourceKey: key } };
    });
    go(qs.length ? 'followups' : 'drafting');
  };
  return (
    <OnboardFrame
      {...frame}
      footer={<PrimaryBar label={busy ? 'Reading your answers' : 'Continue'} onClick={next} disabled={!!issue || busy} note={issue ?? undefined} />}
    >
      <StepHead title="In your own words" sub="Share three different dreams: personal, career, or anything in between. A sentence or two each is plenty. Type, or tap the mic if your browser supports it." />
      <LegacyNotice draft={draft} set={set} />
      <div className="flex flex-col gap-6">
        {FIELDS.map((f, i) => (
          <VoiceField
            key={f.label}
            label={f.label}
            placeholder={f.placeholder}
            value={draft.typed[i]}
            onChange={(v) => set((d) => ({ ...d, typed: d.typed.map((t, j) => (j === i ? v : t)) as [string, string, string] }))}
            testId={`input-typed-${i + 1}`}
          />
        ))}
      </div>
      {busy && <div className="mt-6 flex justify-center"><Dots label="Reading your answers" /></div>}
    </OnboardFrame>
  );
}

export function FollowupsStep({ draft, set, go, frame, back }: StepProps) {
  const f = draft.followups;
  const i = Math.min(f.index, f.questions.length - 1);
  const current = f.answers[i] ?? '';
  const dream = f.dreams[i] ?? 0;
  const advance = (skip: boolean) => {
    const last = i + 1 >= f.questions.length;
    set((d) => ({ ...d, followups: { ...d.followups, skipped: d.followups.skipped.map((s, j) => (j === i ? skip : s)), index: last ? i : i + 1 } }));
    if (last) go('drafting');
  };
  if (i < 0) return null;
  const sameDreamBefore = f.questions.map((q, j) => ({ q, j })).filter(({ j }) => j < i && f.dreams[j] === dream);
  return (
    <OnboardFrame
      {...frame}
      onBack={i > 0 ? () => set((d) => ({ ...d, followups: { ...d.followups, index: i - 1 } })) : back}
      footer={
        <PrimaryBar
          label={i + 1 >= f.questions.length ? 'Draft my dreams' : 'Next question'}
          onClick={() => advance(false)}
          disabled={!current.trim()}
          secondary={<button type="button" className="btn btn-ghost w-full" onClick={() => advance(true)} data-testid="button-skip-followup">Skip</button>}
        />
      }
    >
      <StepHead title="A few quick follow-ups" sub={`Question ${i + 1} of ${f.questions.length}. Up to two per dream. Skip any you like.`} />
      <div className="mb-5 rounded-2xl border border-line bg-accent-soft/50 p-4" data-testid="panel-followup-dream">
        <p className="eyebrow text-accent">Dream {dream + 1}</p>
        <p className="mt-1 text-[15px] leading-[1.5] text-ink" data-testid="text-followup-dream">{draft.typed[dream]}</p>
      </div>
      <div className="flex flex-col gap-3" aria-live="polite">
        {sameDreamBefore.map(({ q, j }) => (
          <div key={`${q}-${j}`} className="flex flex-col gap-2 opacity-70">
            <p className="max-w-[85%] self-start rounded-[18px] rounded-bl-md border border-line bg-paper-2 px-4 py-2.5 text-[14px] text-ink-2">{q}</p>
            <p className="max-w-[85%] self-end rounded-[18px] rounded-br-md bg-accent-soft px-4 py-2.5 text-[14px] text-ink">{f.skipped[j] || !f.answers[j]?.trim() ? 'Skipped' : f.answers[j]}</p>
          </div>
        ))}
        <p className="max-w-[90%] self-start rounded-[18px] rounded-bl-md border border-line bg-paper-2 px-4 py-3 text-[16px] text-ink" data-testid="text-followup-question">{f.questions[i]}</p>
      </div>
      <div className="mt-5">
        <VoiceField
          key={i}
          label={`Your answer about Dream ${dream + 1}`}
          value={current}
          rows={3}
          onChange={(v) => set((d) => ({ ...d, followups: { ...d.followups, answers: d.followups.answers.map((a, j) => (j === i ? v : a)) } }))}
          testId="input-followup"
        />
      </div>
      <PreviewNote>Preview: these questions come from simple local rules in your browser, not an AI model. Your answer only refines Dream {dream + 1}. Nothing you type is sent anywhere.</PreviewNote>
    </OnboardFrame>
  );
}
