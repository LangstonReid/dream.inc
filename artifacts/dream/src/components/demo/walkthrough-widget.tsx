import { forwardRef, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { X } from 'lucide-react';
import type { Dock, Rect } from './walkthrough-geometry';
import { splitPhrase } from './walkthrough-highlight';
import { tourCaptionCopy } from './walkthrough-data';

export type StageRelated = { id: string; label: string; onSelect: () => void };
export type WidgetProps = {
  stepId: string; beatKey: string; label: string; chapters: string[]; chapterIndex: number;
  stepIndex: number; stepCount: number; beatIndex: number; beatCount: number;
  title: string; body: string; phrase?: string; fits: string; related?: StageRelated[];
  dock: Dock; box: Rect | null; paused: boolean; detached: boolean; playing: boolean; hovered: boolean;
  canBack: boolean; canNext: boolean; meter: boolean; autoplayMs: number; nextLabel: string;
  titleRef: RefObject<HTMLHeadingElement | null>;
  onHover: (v: boolean) => void; onBack: () => void; onSkip: () => void; onResume: () => void; onPlay: () => void; onNext: () => void;
};

/** A compact travelling caption. The engine owns its coordinates and motion; this only renders the settled beat. */
export const WalkthroughWidget = forwardRef<HTMLDivElement, WidgetProps>(function WalkthroughWidget(p, ref) {
  const copy = p.stepId.startsWith('q-') ? undefined : tourCaptionCopy(p.title, p.body);
  const parts = splitPhrase(p.body, p.phrase)
    ?? (p.phrase && copy?.captionPhrase ? splitPhrase(p.body, copy.captionPhrase) : null);
  const hidden = p.paused || p.detached;
  const previous = useRef({ title: p.title, body: p.body });
  const [leaving, setLeaving] = useState<{ title: string; body: string } | null>(null);
  useLayoutEffect(() => {
    if (previous.current.title === p.title && previous.current.body === p.body) return;
    setLeaving(previous.current); previous.current = { title: p.title, body: p.body };
    const timer = window.setTimeout(() => setLeaving(null), 200);
    return () => window.clearTimeout(timer);
  }, [p.title, p.body]);
  return (
    <div ref={ref} className="wt-widget" role="dialog" aria-modal="false" aria-hidden={hidden || undefined}
      aria-labelledby={`wt-title-${p.stepId}`} aria-describedby={`wt-body-${p.stepId}`}
      data-testid="guide-widget" data-dock={p.dock} data-ready={p.box ? 'true' : 'false'} data-hidden={hidden ? 'true' : 'false'}
      onMouseEnter={() => p.onHover(true)} onMouseLeave={() => p.onHover(false)}
      style={p.box ? p.dock !== 'sheet' ? { transform: `translate3d(${p.box.left}px, ${p.box.top}px, 0)` } : { bottom: Math.max(0, innerHeight - p.box.top - p.box.height) } : undefined}>
      <div className="wt-top">
        <span className="wt-label">{copy?.eyebrow ?? p.label}</span>
        <button type="button" className="wt-x" onClick={p.onSkip} aria-label="Close guide" data-testid="guide-widget-close"><X size={14} aria-hidden /></button>
      </div>
      <div className="wt-progress" aria-hidden>
        {Array.from({ length: p.stepCount }, (_, i) => <span key={i} data-on={i < p.stepIndex ? 'done' : i === p.stepIndex ? 'now' : 'no'} />)}
      </div>
      <div className="wt-copy">
      {leaving && <div className="wt-leaving" aria-hidden="true"><div className="wt-title">{leaving.title}</div><div className="wt-body">{leaving.body}</div></div>}
      <h2 id={`wt-title-${p.stepId}`} ref={p.titleRef} tabIndex={-1} className="wt-title" data-testid="guide-pointer-title" key={`t-${p.title}`}>{p.title}</h2>
      <p id={`wt-body-${p.stepId}`} className="wt-body" data-testid="guide-pointer-body" aria-live="polite" key={`b-${p.body}`}>
        {parts ? <>{parts[0]}<mark data-testid="guide-pointer-phrase">{parts[1]}</mark>{parts[2]}</> : p.body}
      </p>
      </div>
      <div className="wt-foot">
        <button type="button" className="wt-next" onClick={p.onNext} disabled={!p.canNext} data-testid="guide-pointer-next">{p.nextLabel}</button>
      </div>
    </div>
  );
});
