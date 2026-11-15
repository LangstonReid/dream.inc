import { useId } from 'react';
import { Mic, Square } from 'lucide-react';
import { useSpeech } from '@/hooks/use-speech';
import { cn } from '@/lib/utils';

export function MicButton({ onText, label }: { onText: (t: string) => void; label: string }) {
  const { listening, error, start, stop, supported } = useSpeech(onText);
  if (!supported) return null;
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={listening ? stop : start}
        aria-pressed={listening}
        aria-label={listening ? `Stop voice input for ${label}` : `Speak your answer for ${label}`}
        className={cn('icon-btn', listening && 'border-transparent bg-[#b3261e] text-paper hover:bg-[#8f1e18]')}
        data-testid="button-mic"
      >
        {listening ? <Square size={15} fill="currentColor" /> : <Mic size={17} />}
      </button>
      {listening && (
        <span className="flex items-center gap-1.5 text-[12px] text-ink-2" role="status">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#b3261e] opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#b3261e]" />
          </span>
          Listening... tap to stop
        </span>
      )}
      {error && !listening && <span className="max-w-[240px] text-right text-[12px] text-[#9a2a20]" role="alert">{error}</span>}
    </div>
  );
}

export function VoiceField({
  label, value, onChange, onBlur, placeholder, optional, soft = 300, rows = 3, testId, hint,
}: {
  label: string; value: string; onChange: (v: string) => void; onBlur?: () => void; placeholder?: string; optional?: boolean; soft?: number; rows?: number; testId?: string; hint?: string;
}) {
  const id = useId();
  const over = value.length > soft;
  return (
    <div>
      <label htmlFor={id} className="label">
        {label} {optional && <span className="font-normal text-ink-muted">optional</span>}
      </label>
      <div className="flex items-start gap-2">
        <textarea
          id={id}
          rows={rows}
          className="field min-h-[96px] flex-1"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          aria-describedby={`${id}-count`}
          data-testid={testId}
        />
        <MicButton label={label} onText={(t) => onChange(value.trim() ? `${value.trim()} ${t}` : t)} />
      </div>
      <div className="mt-1.5 flex justify-between gap-3 text-[12px]">
        <span className="text-ink-muted">{hint}</span>
        <span id={`${id}-count`} className={cn('font-mono tabular-nums', over ? 'text-ink-2' : 'text-ink-muted')}>
          {value.length}/{soft}{over ? ' (a little long, that is fine)' : ''}
        </span>
      </div>
    </div>
  );
}
