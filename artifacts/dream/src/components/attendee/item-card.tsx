import { useEffect, useId, useRef, useState } from 'react';
import { Check, Pencil, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

/** One editable sentence card. Used for dreams and gives in onboarding and the portal. */
export function ItemCard({
  text, onSave, selected, onToggle, onRemove, startEditing, placeholder, label, index, testId,
}: {
  text: string;
  onSave: (t: string) => void;
  selected?: boolean;
  onToggle?: () => void;
  onRemove?: () => void;
  startEditing?: boolean;
  placeholder?: string;
  label: string;
  index: number;
  testId?: string;
}) {
  const [editing, setEditing] = useState(!!startEditing || !text.trim());
  const [val, setVal] = useState(text);
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  useEffect(() => {
    if (!editing) setVal(text);
  }, [text, editing]);
  useEffect(() => {
    if (editing && startEditing) ref.current?.focus();
  }, [editing, startEditing]);

  const commit = () => {
    const t = val.trim();
    if (!t) return;
    onSave(t);
    setEditing(false);
  };

  return (
    <div className={cn('card-flat flex gap-3 p-4 transition-colors', selected && 'border-accent bg-accent-soft/40')} data-testid={testId}>
      {onToggle && (
        <button
          type="button"
          role="checkbox"
          aria-checked={!!selected}
          aria-label={`${selected ? 'Deselect' : 'Select'} ${label} ${index + 1}`}
          onClick={onToggle}
          className={cn('-m-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl focus-visible:outline-2 focus-visible:outline-accent')}
          data-testid={`${testId}-toggle`}
        >
          <span className={cn('flex h-6 w-6 items-center justify-center rounded-md border-2', selected ? 'border-accent bg-accent text-accent-foreground' : 'border-line-strong bg-paper')}>
            {selected && <Check size={14} strokeWidth={3} />}
          </span>
        </button>
      )}
      <div className="min-w-0 flex-1">
        {editing ? (
          <div>
            <label htmlFor={id} className="sr-only">{label} {index + 1}</label>
            <textarea
              id={id}
              ref={ref}
              rows={2}
              className="field min-h-[72px]"
              value={val}
              placeholder={placeholder}
              onChange={(e) => {
                setVal(e.target.value);
                onSave(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  commit();
                }
              }}
              data-testid={`${testId}-input`}
            />
            {!val.trim() && <p className="mt-1 text-[12px] text-ink-muted">Write a sentence here, or remove this card.</p>}
            <div className="mt-2 flex gap-2">
              <button type="button" className="btn btn-outline btn-sm" onClick={commit} disabled={!val.trim()} data-testid={`${testId}-done`}>Done</button>
              {onRemove && <button type="button" className="btn btn-ghost btn-sm" onClick={onRemove}><Trash2 size={14} /> Remove</button>}
            </div>
          </div>
        ) : (
          <p className="pt-1.5 text-[15px] leading-[1.5] text-ink">{text}</p>
        )}
      </div>
      {!editing && (
        <button type="button" className="icon-btn -my-1 border-transparent" onClick={() => setEditing(true)} aria-label={`Edit ${label} ${index + 1}`} data-testid={`${testId}-edit`}>
          <Pencil size={15} />
        </button>
      )}
    </div>
  );
}
