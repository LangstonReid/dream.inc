import { forwardRef, type RefObject } from 'react';
import { Pause, Play, X } from 'lucide-react';
import type { Dock, Rect } from './walkthrough-geometry';
import { splitPhrase } from './walkthrough-highlight';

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

/** The docked chapter widget. Text only changes when the stage hands it a new settled beat. */
export const WalkthroughWidget = forwardRef<HTMLDivElement, WidgetProps>(function WalkthroughWidget(p, ref) {
  const parts = splitPhrase(p.body, p.phrase);
  return (
    <div ref={ref} className="wt-widget" role="dialog" aria-modal="false" aria-labelledby={`wt-title-${p.stepId}`} aria-describedby={`wt-body-${p.stepId}`}
      data-testid="guide-widget" data-dock={p.dock} data-ready={p.box ? 'true' : 'false'} onMouseEnter={() => p.onHover(true)} onMouseLeave={() => p.onHover(false)}
      style={p.box && p.dock !== 'sheet' ? { transform: `translate3d(${p.box.left}px, ${p.box.top}px, 0)` } : undefined}>
      {p.chapters.length > 1 && (
        <ol className="wt-chapters" aria-label="Chapters" data-testid="guide-chapters">
          {p.chapters.map((c, i) => <li key={c} data-on={i === p.chapterIndex ? 'true' : 'false'} data-done={i < p.chapterIndex ? 'true' : 'false'} aria-current={i === p.chapterIndex ? 'step' : undefined}>{c}</li>)}
        </ol>
      )}
      <div className="wt-meta">
        <span className="wt-label">{p.label}</span>
        <span className="wt-count" data-testid="guide-pointer-count">{p.stepIndex + 1} of {p.stepCount}</span>
      </div>
      <div className="wt-progress" aria-hidden>
        {Array.from({ length: p.stepCount }, (_, i) => <span key={i} data-on={i < p.stepIndex ? 'done' : i === p.stepIndex ? 'now' : 'no'}>
          {i === p.stepIndex && p.beatCount > 1 && <i style={{ transform: `scaleX(${(p.beatIndex + 1) / p.beatCount})` }} />}
        </span>)}
      </div>
      <h2 id={`wt-title-${p.stepId}`} ref={p.titleRef} tabIndex={-1} className="wt-title" data-testid="guide-pointer-title" key={`t-${p.title}`}>{p.title}</h2>
      <p id={`wt-body-${p.stepId}`} className="wt-body" data-testid="guide-pointer-body" aria-live="polite" key={`b-${p.body}`}>
        {parts ? <>{parts[0]}<mark data-testid="guide-pointer-phrase">{parts[1]}</mark>{parts[2]}</> : p.body}
      </p>
      {p.fits && <p className="wt-fits" data-testid="guide-fits"><span>Where this fits:</span> {p.fits}</p>}
      {p.related && p.related.length > 0 && (
        <div className="wt-related" data-testid="guide-pointer-related">
          <p className="wt-label">Related</p>
          {p.related.map((r) => <button key={r.id} type="button" onClick={r.onSelect} data-testid={`guide-pointer-related-${r.id}`}>{r.label}</button>)}
        </div>
      )}
      {(p.paused || p.detached) && (
        <button type="button" className="wt-resume" onClick={p.onResume} data-testid="guide-pointer-resume"><Play size={14} aria-hidden />Resume tour</button>
      )}
      <div className="wt-foot">
        <button type="button" className="wt-btn" onClick={p.onBack} disabled={!p.canBack} data-testid="guide-pointer-back">Back</button>
        <button type="button" className="wt-skip" onClick={p.onSkip} data-testid="guide-pointer-close">Skip tour</button>
        <button type="button" className="wt-play" onClick={p.onPlay} aria-pressed={p.playing} aria-label={p.playing ? 'Pause tour' : 'Play tour'} data-testid="guide-pointer-play" disabled={p.detached}>
          {p.playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
          {p.meter && <span className="wt-meter" key={`m-${p.beatKey}-${p.body}`} style={{ animationDuration: `${p.autoplayMs}ms` }} aria-hidden />}
        </button>
        <button type="button" className="wt-btn wt-next" onClick={p.onNext} disabled={!p.canNext} data-testid="guide-pointer-next">{p.nextLabel}</button>
      </div>
      <button type="button" className="wt-x" onClick={p.onSkip} aria-label="Close guide" data-testid="guide-widget-close"><X size={15} aria-hidden /></button>
    </div>
  );
});
