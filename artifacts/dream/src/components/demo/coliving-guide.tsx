import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check, Compass, Mail, Play, RotateCcw, X } from 'lucide-react';
import { useStore } from '@/lib/store';
import { getEvents, getThreads } from '@/lib/selectors';
import { colivingMetrics } from '@/lib/coliving-metrics';
import { DEMO_ADMIN_ENABLED, DEMO_START_PATH } from '@/lib/runtime-mode';
import { CopyDemoLink } from './demo-tour';
import type { GuideContext } from './coliving-guide-data';
import { clearGuideRows, pinGuideRows } from './guide-row-order';
import { COLIVING, ROLE_INFO, clearPackDrafts, clearPackPractice, demoRoleFor, routeMatches, setTour, startTour, trapTab, useTour, type DemoRole } from './demo-config';
import { STORY_LINES, walkQuestions, walkthroughFor, type Beat } from './walkthrough-data';
import { WalkthroughStage, type StageControl } from './walkthrough-stage';
import './coliving-guide.css';

type Props = { eventId?: string; token?: string; threadId?: string; onRole: (r: DemoRole, scope?: string) => void };
const MAYA_MATCH = 'cg-e1-maya-portfolio';
const fill = (b: Beat, row?: string): Beat => {
  const sub = (s?: string) => s?.replace(/\{row\}/g, row ? CSS.escape(row) : '__none__');
  return { ...b, target: sub(b.target)!, section: sub(b.section), fallback: sub(b.fallback), press: sub(b.press),
    highlight: b.highlight && { ...b.highlight, target: sub(b.highlight.target)! } };
};

/** One walkthrough engine for both demo packs: tours, Show me answers, story and closing. */
export function WalkthroughGuide({ eventId, token, threadId, onRole }: Props) {
  const { state, reset } = useStore(), tour = useTour(), nav = useNavigate(), { pathname, search } = useLocation();
  const events = getEvents(state);
  const first = events[0];
  const viewRole = demoRoleFor(pathname), role: DemoRole = tour.role ?? viewRole;
  const [menu, setMenu] = useState(false), [playing, setPlaying] = useState(false), [manual, setManual] = useState(false);
  const [beat, setBeat] = useState(0), [nonce, setNonce] = useState(0), [rowId, setRowId] = useState<string>();
  const control = useRef<StageControl | null>(null);
  const [preparedRun, setPreparedRun] = useState(-1);
  const recoveredClicks = useRef(new Set<string>());

  // Keep the sidebar clear of the Show me pill.
  useEffect(() => {
    const pill = document.querySelector<HTMLElement>('.cg-guide .demo-guide-toggle');
    if (!pill) return;
    const root = document.documentElement, previous = root.style.getPropertyValue('--demo-guide-reserve');
    const measure = () => root.style.setProperty('--demo-guide-reserve', `${Math.ceil(innerHeight - pill.getBoundingClientRect().top + 16)}px`);
    const observer = new ResizeObserver(measure); observer.observe(pill); window.addEventListener('resize', measure); measure();
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); if (previous) root.style.setProperty('--demo-guide-reserve', previous); else root.style.removeProperty('--demo-guide-reserve'); };
  }, []);

  // Tours always start in the pack's first community. Show me answers keep the scope they were asked from.
  const firstCtx: GuideContext = { eventId: first?.id, token: first?.token, threadId };
  const ctx: GuideContext = tour.guideContext ?? (tour.mode === 'question' ? { eventId, token, threadId } : firstCtx);
  const ownThread = getThreads(state).find((t) => t.matchId === MAYA_MATCH)?.id;
  const gap = useMemo(() => COLIVING ? colivingMetrics(state, ctx.eventId ?? 'e1').categories.find((x) => x.label === 'Career introductions') : undefined, [state, ctx.eventId]);
  const defaultThread = getThreads(state).find(t => t.id === (ctx.threadId ?? threadId)) ?? getThreads(state)[0];
  const fullCtx: GuideContext = { ...ctx, threadId: COLIVING ? (ownThread ?? `cg-thread-${MAYA_MATCH}`) : defaultThread?.id, personId: defaultThread?.personId, careerWanted: gap?.wanted, careerOffered: gap?.offered };
  const walk = useMemo(() => walkthroughFor(role, fullCtx, COLIVING),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [role, fullCtx.eventId, fullCtx.token, fullCtx.threadId, gap?.wanted, gap?.offered]);
  const questions = useMemo(() => walkQuestions(role, fullCtx, COLIVING),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [role, fullCtx.eventId, fullCtx.token, fullCtx.threadId, gap?.wanted, gap?.offered]);
  const menuQuestions = walkQuestions(viewRole, { eventId, token, threadId, careerWanted: gap?.wanted, careerOffered: gap?.offered }, COLIVING);
  const question = tour.mode === 'question' ? questions.find((q) => q.id === tour.question) : undefined;
  const stepIndex = Math.min(tour.step, walk.steps.length - 1);
  const step = question?.step ?? walk.steps[stepIndex];
  const identity = `${tour.run}:${question?.id ?? step.id}`;
  const active = tour.active && tour.welcomed;
  // The inbox stays unread throughout guidance, including route/data/scroll transitions.
  // Pausing or leaving starts a fresh, normal two-second focused-read interval.
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-demo-walkthrough-active', active && !manual);
    return () => document.documentElement.removeAttribute('data-demo-walkthrough-active');
  }, [active, manual]);
  useLayoutEffect(() => {
    const composer = document.querySelector<HTMLElement>('[data-tour="messages-composer"]');
    if (!composer) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty('--demo-composer-h', `${Math.ceil(composer.getBoundingClientRect().height)}px`);
    const observer = new ResizeObserver(measure);
    observer.observe(composer); measure();
    return () => { observer.disconnect(); root.style.removeProperty('--demo-composer-h'); };
  }, [pathname]);
  const centered = !question && (step.kind === 'story' || step.kind === 'closing');
  const currentBeat = step.beats[Math.min(beat, Math.max(0, step.beats.length - 1))];
  // A beat may change page inside a stop where the interface has no path between them.
  const matchRoute = currentBeat?.route ?? step.route;
  const goRoute = currentBeat?.go ?? currentBeat?.route ?? step.go ?? step.route;
  const ready = routeMatches(matchRoute, pathname, search) && viewRole === role;
  const keepsRows = step.beats.some((b) => b.pinRow);

  const exit = useCallback(() => {
    setPlaying(false); setMenu(false); setManual(false); clearGuideRows(); setRowId(undefined);
    setTour((t) => ({ ...t, active: false, paused: false, welcomed: true }));
  }, []);

  // Restore browser fixtures before binding any targets. This also makes stateful
  // Show me answers independent of earlier accepts, consents and profile edits.
  const startedRun = useRef(-1);
  useLayoutEffect(() => {
    if (!active || startedRun.current === tour.run) return;
    startedRun.current = tour.run;
    reset(); clearPackDrafts(); recoveredClicks.current.clear();
    setMenu(false); setManual(false); setBeat(0); setRowId(undefined); clearGuideRows();
    if (tour.mode !== 'question') { onRole(role, first?.id); if (!tour.guideContext) setTour((t) => ({ ...t, guideContext: { eventId: first?.id, token: first?.token } })); }
    else onRole(role, ctx.eventId);
    setPreparedRun(tour.run);
  }, [active, tour.run, tour.mode, tour.guideContext, role, first?.id, first?.token, onRole, reset, ctx.eventId]);

  const recoverClick = () => {
    const key = `${identity}:${beat}`;
    if (recoveredClicks.current.has(key)) return false;
    recoveredClicks.current.add(key);
    reset(); clearPackDrafts(); clearGuideRows(); setRowId(undefined);
    onRole(role, ctx.eventId);
    // Replay this step's setup too, including selecting and pinning its waiting row.
    setBeat(0); setNonce(n => n + 1);
    return true;
  };

  // Forward progression only ever clicks real elements (the stage presses `exitVia`). Routing here covers
  // starts, Resume, Back and Show me. A click that does not open the page pauses the tour; it never routes.
  // A visitor who wanders off pauses the tour; we never pull them back.
  const navKey = `${identity}|${matchRoute}`;
  const navigated = useRef(''), arrived = useRef('');
  const viaFlight = useRef(false), fallbackTimer = useRef<number | undefined>(undefined);
  const [navMode, setNavMode] = useState<'start' | 'route' | 'click' | 'click-failed'>('start');
  const loc = useRef({ pathname, search }); loc.current = { pathname, search };
  useEffect(() => {
    if (!active) return;
    if (navigated.current !== navKey) {
      const sameStep = navigated.current.startsWith(`${identity}|`);
      navigated.current = navKey; arrived.current = '';
      if (!sameStep && !keepsRows) { clearGuideRows(); setRowId(undefined); }
      const clicked = viaFlight.current; viaFlight.current = false;
      window.clearTimeout(fallbackTimer.current);
      if (manual || centered) return;
      if (clicked) {
        setNavMode('click');
        // The router may commit the clicked route a moment later. If it never does, pause with Resume.
        if (!routeMatches(matchRoute, pathname, search)) fallbackTimer.current = window.setTimeout(() => {
          if (!routeMatches(matchRoute, loc.current.pathname, loc.current.search)) { setNavMode('click-failed'); setManual(true); setPlaying(false); }
        }, 1500);
        return;
      }
      if (!routeMatches(matchRoute, pathname, search)) { setNavMode('route'); nav(goRoute); }
      return;
    }
    if (ready) arrived.current = navKey;
    else if (arrived.current === navKey && !manual && !centered && !viaFlight.current) { setManual(true); setPlaying(false); }
  }, [active, navKey, identity, keepsRows, matchRoute, goRoute, ready, manual, centered, pathname, search, nav]);
  useEffect(() => () => window.clearTimeout(fallbackTimer.current), []);
  useEffect(() => () => clearGuideRows(), []);

  const goStep = (to: number, atEnd = false) => {
    const n = Math.max(0, Math.min(walk.steps.length - 1, to));
    if (n === tour.step) return;
    // Enter the intended beat atomically. A stale first beat could otherwise pin
    // a different waiting row while Back is returning to the previous Accept.
    setBeat(atEnd ? Math.max(0, walk.steps[n].beats.length - 1) : 0);
    setMenu(false);
    setTour((t) => ({ ...t, step: n, paused: false }));
  };
  const advance = () => {
    if (question) { exit(); return; }
    if (beat < step.beats.length - 1) { setBeat((b) => b + 1); return; }
    if (step.kind === 'closing') { exit(); return; }
    goStep(stepIndex + 1);
  };
  const back = () => {
    if (beat > 0) { setBeat((b) => b - 1); return; }
    if (stepIndex > 0) goStep(stepIndex - 1, true);
  };
  const resume = () => {
    setMenu(false); setManual(false); onRole(role, ctx.eventId);
    if (!routeMatches(matchRoute, pathname, search)) { navigated.current = navKey; arrived.current = ''; setNavMode('route'); nav(goRoute); }
    setNonce((n) => n + 1);
  };
  const advanceRef = useRef(advance), backRef = useRef(back);
  advanceRef.current = advance; backRef.current = back;

  // Manual clicks and typing pause the tour and move the cursor aside. Keys: arrows, Escape, anything else pauses play.
  const live = useRef({ active, menu, manual, centered });
  live.current = { active, menu, manual, centered };
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (!e.isTrusted || !el) return;
      if (!el.closest('.cg-guide')) setMenu(false);
      if (!live.current.active || live.current.centered || el.closest('[data-guide-ui],.demo-scrim,.wt-scrim')) return;
      setPlaying(false); setManual(true);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && live.current.menu) { e.preventDefault(); setMenu(false); document.querySelector<HTMLButtonElement>('[data-testid="button-role-toggle"]')?.focus(); return; }
      if (!live.current.active) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest('[data-testid="guide-pointer-play"]') && ['Enter', ' '].includes(e.key)) return;
      if (['Shift', 'Control', 'Meta', 'Alt', 'Tab'].includes(e.key)) return;
      setPlaying(false);
      if (e.key === 'Escape') { e.preventDefault(); exit(); return; }
      if (el?.matches('input,textarea,select,[contenteditable="true"]')) { if (e.isTrusted && !el.closest('[data-guide-ui]')) setManual(true); return; }
      if (el?.closest('[data-guide-ui]') && ['Enter', ' '].includes(e.key)) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); backRef.current(); }
      if (e.key === 'ArrowRight') { e.preventDefault(); if (live.current.centered) advanceRef.current(); else control.current?.next(); }
    };
    document.addEventListener('click', click, true); window.addEventListener('keydown', key);
    return () => { document.removeEventListener('click', click, true); window.removeEventListener('keydown', key); };
  }, [exit]);
  useEffect(() => { if (!active || centered) setPlaying(false); }, [active, centered]);
  // Autoplay through centered steps is not wanted; story and closing wait for the visitor.

  const openQuestion = (id: string, fromRelated = false) => {
    clearGuideRows(); setPlaying(false); setMenu(false); setManual(false); setBeat(0);
    const r = fromRelated ? role : viewRole;
    onRole(r, fromRelated ? ctx.eventId : eventId);
    setTour((t) => ({ ...t, welcomed: true, active: true, paused: false, mode: 'question', question: id, role: r, step: 0, run: t.run + 1, guideContext: fromRelated ? ctx : { eventId, token, threadId } }));
  };
  const restart = () => { exit(); setTour((t) => ({ ...t, welcomed: false, mode: 'tour', question: undefined, step: 0 })); };
  const pinRow = (row: HTMLElement) => {
    const id = row.dataset.guideMatchId;
    if (!id || !ctx.eventId) return;
    const ids = Array.from(row.parentElement?.querySelectorAll<HTMLElement>('[data-guide-match-id][data-tour="guide-match-row"]') ?? []).map((r) => r.dataset.guideMatchId!);
    pinGuideRows(ctx.eventId, ids);
    row.style.minHeight = `${row.getBoundingClientRect().height}px`; row.dataset.guideLocked = 'true';
    setRowId(id);
  };
  const related = question?.related.map((id) => {
    const q = questions.find((x) => x.id === id);
    return q ? { id, label: q.question, onSelect: () => openQuestion(id, true) } : null;
  }).filter((x): x is { id: string; label: string; onSelect: () => void } => !!x);

  const checklistWalk = walkthroughFor(viewRole, { eventId, token, threadId }, COLIVING);
  const checklist = Array.from(new Map(checklistWalk.steps.filter((s) => s.screen).map((s) => [s.screen!, s])).values());
  const seen = checklist.filter((s) => tour.seen.includes(s.screen!)).length;
  const closeRef = useRef<HTMLButtonElement>(null), cardRef = useRef<HTMLElement>(null);
  useEffect(() => { if (menu) closeRef.current?.focus(); }, [menu]);
  useEffect(() => { if (active && centered) cardRef.current?.querySelector<HTMLElement>('h2')?.focus(); }, [active, centered, identity]);

  const other: DemoRole = role === 'organizer' ? 'attendee' : 'organizer';
  const tourLabel = question ? 'Show me' : `${ROLE_INFO[role].label} tour`;
  const showStage = active && preparedRun === tour.run && !centered && !!currentBeat;
  const progressIndex = walk.steps.slice(0, stepIndex).reduce((n, s) => n + s.beats.length, 0) + beat;
  const progressCount = walk.steps.reduce((n, s) => n + s.beats.length, 0);
  const bothCompleted = !!tour.completedRoles?.includes('attendee') && !!tour.completedRoles?.includes('organizer');
  useEffect(() => {
    if (!active || question || step.kind !== 'closing') return;
    setTour(t => t.completedRoles?.includes(role) ? t : { ...t, completedRoles: [...(t.completedRoles ?? []), role] });
  }, [active, question, step.kind, role]);

  return <>
    <div className="demo-guide cg-guide" data-guide-ui data-testid="role-switcher">
      {menu && <div className="demo-guide-panel" role="dialog" aria-label="Show me" data-testid="show-me-panel">
        <div className="flex items-center justify-between"><p className="demo-kicker">{ROLE_INFO[viewRole].label} · Show me</p><button ref={closeRef} className="demo-icon" aria-label="Close Show me" onClick={() => setMenu(false)}><X size={16} /></button></div>
        {active && manual && <button className="demo-btn demo-btn-primary mt-3 w-full" onClick={resume} data-testid="button-resume-guide"><Play size={14} />Resume {ROLE_INFO[role].label.toLowerCase()} tour</button>}
        {!active && <button className="demo-btn demo-btn-primary mt-3 w-full" onClick={() => { setMenu(false); startTour(viewRole); }} data-testid="button-start-tour"><Play size={14} />Take the {ROLE_INFO[viewRole].label.toLowerCase()} tour</button>}
        {menuQuestions.length > 0 && <ul className="cg-questions">{menuQuestions.map((q) => <li key={q.id}><button onClick={() => openQuestion(q.id)} data-testid={`show-me-${q.id}`}>{q.question}</button></li>)}</ul>}
        <details className="mt-3 border-t border-line pt-3"><summary className="cursor-pointer text-sm text-ink-muted">{seen} of {checklist.length} parts seen</summary><ul className="mt-2">{checklist.map((s) => <li key={s.id} className="demo-check" data-done={tour.seen.includes(s.screen!) ? 'true' : 'false'}><span className="demo-check-box">{tour.seen.includes(s.screen!) && <Check size={12} />}</span><span>{s.beats[0]?.title ?? s.title}</span></li>)}</ul></details>
        <div className="mt-3 grid gap-2 border-t border-line pt-3">
          {DEMO_ADMIN_ENABLED && <><Link className="demo-btn" to="/admin" onClick={() => setMenu(false)}>Super Admin overview</Link><Link className="demo-btn" to="/admin/matching" onClick={() => setMenu(false)}>Super Admin matching desk</Link></>}
          <button className="demo-btn" onClick={restart} data-testid="button-restart-tour"><RotateCcw size={14} />Restart tour</button>
          <CopyDemoLink testId="button-copy-demo-link-guide" />
          <button className="tlink justify-self-start text-xs" onClick={() => { exit(); reset(); clearPackPractice(); nav(DEMO_START_PATH); }} data-testid="button-reset-demo">Reset fictional data</button>
        </div>
      </div>}
      <button className="demo-guide-toggle" aria-expanded={menu} onClick={() => { setPlaying(false); setMenu((v) => !v); }} data-tour="guide-origin" data-testid="button-role-toggle">
        <Compass size={16} />Show me{active && manual ? <span className="demo-guide-count">Resume</span> : <span className="demo-guide-count">{seen}/{checklist.length}</span>}
      </button>
    </div>

    {showStage && <WalkthroughStage key={`${tour.run}:${nonce}`} beatKey={`${identity}:${beat}:${nonce}:${manual && !ready ? 'd' : 'l'}`}
      beat={fill(currentBeat, rowId)} beatIndex={beat} beatCount={step.beats.length} stepId={step.id}
      label={ROLE_INFO[role].label} chapters={question ? [] : walk.chapters} chapterIndex={step.chapter}
      stepIndex={question ? 0 : progressIndex} stepCount={question ? 1 : progressCount} fits={step.fits}
      detached={manual && !ready} transitioning={!ready && !manual} pageKey={`${pathname}${search}`} paused={manual} playing={playing && !manual}
      onNext={() => advanceRef.current()} onBack={question || (stepIndex === 0 && beat === 0) ? undefined : () => backRef.current()}
      onSkip={exit} onResume={resume} onPlayToggle={() => setPlaying((v) => !v)} onPinRow={pinRow}
      onRecoverClick={recoverClick}
      exitVia={question ? undefined : beat < step.beats.length - 1 ? step.beats[beat + 1].via : walk.steps[stepIndex + 1]?.via}
      onViaClick={() => { viaFlight.current = true; }} navMode={navMode}
      related={related} nextLabel={question ? 'Done' : 'Next'} control={control} />}

    {active && centered && step.kind === 'story' && <div className="wt-scrim" data-guide-ui>
      <section ref={cardRef} className="wt-story" role="dialog" aria-modal="true" aria-labelledby="guide-story-title" data-testid="guide-story-card" onKeyDown={(e) => trapTab(e, cardRef.current)}>
        <div className="flex items-center justify-between"><p className="demo-kicker">{tourLabel} · The whole picture</p><button className="demo-icon" onClick={exit} aria-label="Close guide" data-testid="button-story-close"><X size={16} /></button></div>
        <h2 id="guide-story-title" tabIndex={-1} className="demo-serif mt-4 text-[30px] leading-tight text-ink outline-none">{step.title}</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{step.body}</p>
        <ol className="wt-loop" data-testid="guide-story-lines">{STORY_LINES.map((line, i) => {
          const text = COLIVING ? line : line.replace('Residents', 'Members').replace('residents', 'members').replace('the house', 'their community');
          return <li key={line} style={{ animationDelay: `${120 + i * 140}ms` }}>{text}</li>;
        })}</ol>
        <p className="wt-loop-back" aria-hidden>And round again.</p>
        <div className="mt-6 flex justify-between gap-2"><button className="demo-btn" onClick={() => back()} data-testid="button-story-back">Back</button><button className="demo-btn demo-btn-primary" onClick={() => advance()} data-testid="button-story-next">Next</button></div>
      </section>
    </div>}

    {active && centered && step.kind === 'closing' && <div className="cg-closing demo-scrim" data-guide-ui>
      <section ref={cardRef} className="demo-dialog" role="dialog" aria-modal="true" aria-labelledby="guide-closing-title" data-testid="guide-closing-card" onKeyDown={(e) => trapTab(e, cardRef.current)}>
        <p className="demo-kicker">{tourLabel} · Try a pilot</p>
        <h2 id="guide-closing-title" tabIndex={-1} className="demo-serif mt-4 text-3xl outline-none">{step.title}</h2>
        <p className="mt-4 leading-relaxed">{step.body}</p>
        {!bothCompleted && <button className="demo-btn demo-btn-primary mt-5 w-full" onClick={() => { onRole(other, first?.id); startTour(other); }} data-testid="button-tour-switch">See the {other === 'organizer' ? 'organizer' : 'resident'} tour</button>}
        <div className={bothCompleted ? 'mt-5' : 'mt-2'}><CopyDemoLink className={`demo-btn w-full${bothCompleted ? ' demo-btn-primary' : ''}`} testId={`button-copy-demo-link-${role}`} /></div>
        <p className="mt-1.5 text-[12px] text-ink-muted" data-testid="guide-closing-share">Send this to a colleague so they can try it too.</p>
        <a className="demo-btn mt-4 w-full" href="mailto:hello@dream.inc" data-testid="link-pilot-email"><Mail size={15} aria-hidden />Email hello@dream.inc</a>
        <div className="mt-5 flex justify-between text-[13px]"><button className="tlink" onClick={() => back()} data-testid="button-closing-back">Back</button><button className="tlink" onClick={exit} data-testid="button-tour-finish">Finish</button><button className="tlink" onClick={exit} data-testid="button-closing-close">Close</button></div>
      </section>
    </div>}
  </>;
}

/** Older name kept for existing imports. */
export const ColivingGuide = WalkthroughGuide;
export default WalkthroughGuide;
