import { useState } from 'react';
import { ArrowRight, MessageSquareText, MousePointerClick } from 'lucide-react';
import { OnboardFrame, PreviewNote, PrimaryBar, StepHead } from '@/components/attendee/onboard-frame';
import { VoiceField } from '@/components/attendee/voice-field';
import { Dots } from '@/components/dream';
import { previewFollowups } from '@/lib/attendee/drafting';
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
  { label: 'What are you most aiming for right now?', placeholder: "e.g. I'm trying to get my first 10 paying customers for my design studio." },
  { label: "What's standing in the way?", placeholder: "e.g. I don't know anyone who has sold to this kind of client before." },
  { label: 'What would make the next 3 months a win?', placeholder: 'e.g. Two intro calls with people who\u2019ve done this, and one signed client.' },
];

export function TypedStep({ draft, set, go, frame }: StepProps) {
  const [busy, setBusy] = useState(false);
  const ok = draft.typed[0].trim().length >= 20;
  const next = async () => {
    const key = hashKey(draft.typed.map((t) => t.trim()));
    if (draft.followups.sourceKey === key) {
      go(draft.followups.questions.length ? 'followups' : 'drafting');
      return;
    }
    setBusy(true);
    let questions: string[] = [];
    try {
      questions = await withTimeout(previewFollowups(draft.typed));
    } catch {
      questions = [];
    }
    setBusy(false);
    set((d) => {
      const answers = questions.map((q) => {
        const i = d.followups.questions.indexOf(q);
        return i >= 0 ? d.followups.answers[i] ?? '' : '';
      });
      return { ...d, followups: { questions, answers, skipped: questions.map(() => false), index: 0, sourceKey: key } };
    });
    go(questions.length ? 'followups' : 'drafting');
  };
  return (
    <OnboardFrame
      {...frame}
      footer={<PrimaryBar label={busy ? 'Reading your answers' : 'Continue'} onClick={next} disabled={!ok || busy} note={!ok ? `A little more on the first one: ${Math.max(0, 20 - draft.typed[0].trim().length)} more characters.` : undefined} />}
    >
      <StepHead title="In your own words" sub="A sentence or two each is plenty. Type, or tap the mic if your browser supports it." />
      <div className="flex flex-col gap-6">
        {FIELDS.map((f, i) => (
          <VoiceField
            key={f.label}
            label={f.label}
            placeholder={f.placeholder}
            optional={i > 0}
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
  const advance = (skip: boolean) => {
    const last = i + 1 >= f.questions.length;
    set((d) => ({ ...d, followups: { ...d.followups, skipped: d.followups.skipped.map((s, j) => (j === i ? skip : s)), index: last ? i : i + 1 } }));
    if (last) go('drafting');
  };
  if (i < 0) return null;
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
      <StepHead title="A couple of quick follow-ups" sub={`Question ${i + 1} of ${f.questions.length}. Skip any you like.`} />
      <div className="flex flex-col gap-3" aria-live="polite">
        {f.questions.slice(0, i).map((q, j) => (
          <div key={q} className="flex flex-col gap-2 opacity-70">
            <p className="max-w-[85%] self-start rounded-[18px] rounded-bl-md border border-line bg-paper-2 px-4 py-2.5 text-[14px] text-ink-2">{q}</p>
            <p className="max-w-[85%] self-end rounded-[18px] rounded-br-md bg-accent-soft px-4 py-2.5 text-[14px] text-ink">{f.skipped[j] || !f.answers[j]?.trim() ? 'Skipped' : f.answers[j]}</p>
          </div>
        ))}
        <p className="max-w-[90%] self-start rounded-[18px] rounded-bl-md border border-line bg-paper-2 px-4 py-3 text-[16px] text-ink" data-testid="text-followup-question">{f.questions[i]}</p>
      </div>
      <div className="mt-5">
        <VoiceField
          key={i}
          label="Your answer"
          value={current}
          rows={3}
          onChange={(v) => set((d) => ({ ...d, followups: { ...d.followups, answers: d.followups.answers.map((a, j) => (j === i ? v : a)) } }))}
          testId="input-followup"
        />
      </div>
      <PreviewNote>Preview: these questions come from simple rules in your browser, not an AI model. Nothing you type is sent anywhere.</PreviewNote>
    </OnboardFrame>
  );
}
