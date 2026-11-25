import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Link2, Mail, RotateCcw, X } from 'lucide-react';
import { useStore } from '@/lib/store';
import { activeMembership, currentAccount, patchMembership } from '@/lib/attendee/account';
import { colivingDemo } from '@/lib/runtime-mode';
import {
  COLIVING, DEFAULT_DRAFT, OPERATOR, copyText, demoRoleFor, packRootUrl, rememberWelcome, ROLE_INFO, routeMatches, setTour, startTour, tourSteps, trapTab, usePrefersReducedMotion, useTour, type DemoRole,
} from './demo-config';

export function CopyDemoLink({ className = 'demo-btn w-full', testId = 'button-copy-demo-link' }: { className?: string; testId?: string }) {
  const [status, setStatus] = useState<'idle' | 'ok' | 'fail'>('idle');
  const url = typeof window !== 'undefined' ? packRootUrl() : '';
  useEffect(() => { if (status !== 'ok') return; const t = setTimeout(() => setStatus('idle'), 2400); return () => clearTimeout(t); }, [status]);
  return (
    <div>
      <button type="button" className={className} onClick={async () => setStatus((await copyText(url)) ? 'ok' : 'fail')} data-testid={testId}>
        {status === 'ok' ? <Check size={15} aria-hidden /> : <Link2 size={15} aria-hidden />}{status === 'ok' ? 'Link copied' : 'Copy demo link'}
      </button>
      <p role="status" aria-live="polite" className="mt-1.5 text-[12px] text-ink-muted" data-testid={`${testId}-status`}>
        {status === 'fail' && <>Your browser blocked copying. Select this link instead: <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="demo-input mt-1" aria-label="Demo link" data-testid={`${testId}-fallback`} /></>}
      </p>
    </div>
  );
}

function findTarget(selectors: string[]): HTMLElement | null {
  for (const s of selectors) {
    try {
      const el = document.querySelector<HTMLElement>(s);
      if (el && el.getClientRects().length) return el;
    } catch { /* invalid selector, try next */ }
  }
  return null;
}

export function DemoWelcome({ onRole }: { onRole: (r: DemoRole) => void }) {
  const tour = useTour();
  const ref = useRef<HTMLDivElement>(null);
  const prev = useRef<Element | null>(null);
  const open = !tour.welcomed;
  useEffect(() => {
    if (!open) return;
    rememberWelcome();
    prev.current = document.activeElement;
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    return () => { (prev.current as HTMLElement | null)?.focus?.(); };
  }, [open]);
  if (!open) return null;
  const explore = () => setTour((t) => ({ ...t, welcomed: true, active: false }));
  const go = (r: DemoRole) => { onRole(r); startTour(r); };
  return (
    <div className="demo-scrim" data-testid="demo-welcome">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="demo-welcome-title" className="demo-dialog demo-rise"
        onKeyDown={(e) => { if (e.key === 'Escape') explore(); trapTab(e, ref.current); }}>
        <p className="demo-kicker">{OPERATOR} · {COLIVING ? 'Brussels · fictional' : 'a fictional community'}</p>
        <h2 id="demo-welcome-title" className="demo-serif mt-3 text-[34px] leading-[1.05] sm:text-[42px]">Welcome in.</h2>
        <p className="mt-4 text-[16px] leading-[1.6] text-ink-2">
          {COLIVING
            ? 'Each resident shares three things they want and three things they can offer. Dream introduces the people who can help each other, and the community team sees who is connecting and what residents need.'
            : <>Dream helps a new resident turn specific everyday hopes and useful offers into personal introductions.
          The community team sees, quietly and clearly, whether people are actually connecting.</>}
        </p>
        <div className="mt-7 grid gap-3 sm:grid-cols-2">
          {(['attendee', 'organizer'] as const).map((r) => (
            <button key={r} type="button" onClick={() => go(r)} className="demo-path" data-testid={`button-welcome-${r}`}>
              <span className="demo-kicker">{ROLE_INFO[r].label}</span>
              <span className="demo-serif text-[22px] leading-tight text-ink">See it as {r==='attendee'?'a resident':'the community team'}</span>
              <span className="text-[13px] font-medium text-ink">Follow {ROLE_INFO[r].persona}</span>
              <span className="text-[13px] text-ink-muted">{ROLE_INFO[r].value}</span>
              <ArrowRight size={16} className="demo-path-arrow" aria-hidden />
            </button>
          ))}
        </div>
        {COLIVING && <p className="mt-3 text-[13px] text-ink-muted" data-testid="text-welcome-duration">About 3 minutes each.</p>}
        <button type="button" className="tlink mt-6 text-[14px]" onClick={explore} data-testid="button-welcome-explore">Explore on my own</button>
      </div>
    </div>
  );
}

function DraftPanel() {
  const tour = useTour();
  const {state,update}=useStore();
  const account=currentAccount(state),membership=activeMembership(account);
  const base=colivingDemo&&membership?{dreams:membership.profile.dreams.map(x=>x.text),gives:membership.profile.gives.map(x=>x.text)}:DEFAULT_DRAFT;
  const draft = tour.draft ?? base;
  const edit = (kind: 'dreams' | 'gives', i: number, v: string) => {
    setTour((t) => { const d = t.draft ?? base; return { ...t, draft: { ...d, [kind]: d[kind].map((x, j) => (j === i ? v : x)) } }; });
    if(colivingDemo&&account&&membership)update(s=>patchMembership(s,account.id,membership.eventId,m=>({...m,profile:{...m.profile,[kind]:m.profile[kind].map((item,j)=>j===i?{...item,text:v}:item)}})));
  };
  return (
    <div className="mt-4 space-y-4" data-testid="demo-draft">
      {(['dreams', 'gives'] as const).map((kind) => (
        <fieldset key={kind}>
          <legend className="demo-kicker mb-2">{kind === 'dreams' ? 'Dreams · I would love to' : 'Gives · I can help with'}</legend>
          <div className="space-y-1.5">
            {draft[kind].map((v, i) => (
              <input key={i} value={v} onChange={(e) => edit(kind, i, e.target.value)} aria-label={`${kind === 'dreams' ? 'Dream' : 'Give'} ${i + 1}`}
                className="demo-input" data-testid={`input-draft-${kind}-${i}`} />
            ))}
          </div>
        </fieldset>
      ))}
      {tour.draft && <button type="button" className="tlink inline-flex items-center gap-1.5 text-[13px]" onClick={() => setTour((t) => ({ ...t, draft: undefined }))}><RotateCcw size={13} aria-hidden />Restore examples</button>}
    </div>
  );
}

export function DemoTour({ eventId, token, threadId, onRole }: { eventId?: string; token?: string; threadId?: string; onRole: (r: DemoRole) => void }) {
  const tour = useTour();
  const nav = useNavigate();
  const { pathname, search } = useLocation();
  const reduced = usePrefersReducedMotion();
  const role: DemoRole = tour.role ?? 'organizer';
  const steps = useMemo(() => tourSteps(role, { eventId, token, threadId }), [role, eventId, token, threadId]);
  const index = Math.min(tour.step, steps.length - 1);
  const step = tour.active ? steps[index] : undefined;
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [missing, setMissing] = useState(false);
  const [compact, setCompact] = useState(false);
  useEffect(()=>{setCompact(COLIVING&&window.matchMedia('(max-width: 639px)').matches);},[index,role,tour.run]);
  const navigated = useRef('');
  const expectedRoute = useRef('');
  const card = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const restore = useRef<Element | null>(null);
  const offRoute = !!step?.to && !routeMatches(step.to, pathname, search);

  // Navigate once per step so a user can still wander away freely.
  useEffect(() => {
    if (!step) return;
    const key = `${tour.run}:${role}:${step.id}`;
    if (navigated.current === key) {
      if (COLIVING && (demoRoleFor(pathname) !== role || !routeMatches(expectedRoute.current, pathname, search))) {
        setTour(t => ({ ...t, active: false, welcomed: true }));
      }
      return;
    }
    navigated.current = key;
    expectedRoute.current = step.to ?? `${pathname}${search}`;
    if (step.to && !routeMatches(step.to, pathname, search)) nav(step.to);
  }, [step, role, tour.run, pathname, search, nav]);

  // Find, scroll to and follow the target once the route is ready.
  useEffect(() => {
    setRect(null); setMissing(false);
    if (!step?.target || offRoute) return;
    let el: HTMLElement | null = null;
    let tries = 0, timer = 0, raf = 0;
    let ro: ResizeObserver | undefined;
    const measure = () => { if (el?.isConnected) setRect(el.getBoundingClientRect()); };
    const onMove = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); };
    const look = () => {
      el = findTarget(step.target!);
      if (el) {
        el.setAttribute('data-tour-active', 'true');
        el.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
        measure();
        window.addEventListener('scroll', onMove, true);
        window.addEventListener('resize', onMove);
        if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(onMove); ro.observe(el); }
      } else if (++tries < 30) timer = window.setTimeout(look, 120);
      else setMissing(true);
    };
    look();
    return () => {
      clearTimeout(timer); cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onMove, true); window.removeEventListener('resize', onMove);
      ro?.disconnect(); el?.removeAttribute('data-tour-active');
    };
  }, [step, offRoute, reduced]);

  // Focus management: remember the opener, focus each step heading, restore on close.
  useEffect(() => {
    if (!tour.active) return undefined;
    restore.current = document.activeElement;
    return () => { const r = restore.current as HTMLElement | null; if (r?.isConnected) r.focus?.(); };
  }, [tour.active]);
  useEffect(() => { if (tour.active) heading.current?.focus({ preventScroll: true }); }, [tour.active, index]);
  useEffect(() => { if (step?.screen) setTour((t) => (t.seen.includes(step.screen!) ? t : { ...t, seen: [...t.seen, step.screen!] })); }, [step]);

  if (!step || (COLIVING && (demoRoleFor(pathname) !== role || offRoute ||
    (navigated.current === `${tour.run}:${role}:${step.id}` && !routeMatches(expectedRoute.current, pathname, search))))) return null;
  const close = () => setTour((t) => ({ ...t, active: false }));
  const go = (n: number) => setTour((t) => ({ ...t, step: Math.max(0, Math.min(steps.length - 1, n)) }));
  const other: DemoRole = role === 'attendee' ? 'organizer' : 'attendee';
  const switchPath = () => { onRole(other); startTour(other); };
  const last = index === steps.length - 1;
  const pad = 6;

  return (
    <>
      {rect && !offRoute && (
        <div aria-hidden className="demo-spot" style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />
      )}
      <div ref={card} role="dialog" aria-modal="false" aria-labelledby="demo-step-title" aria-describedby="demo-step-body"
        className={`demo-card ${step.kind === 'closing' ? 'demo-card-center' : ''}`} data-testid="demo-tour-card"
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
        <div className="demo-card-body">
        <div className="flex items-center justify-between gap-3">
          <p className="demo-kicker">{ROLE_INFO[role].label} tour · {index + 1} of {steps.length}</p>
          <div className="flex items-center gap-2">
            {COLIVING&&step.kind!=='closing'&&<button type="button" className="tlink whitespace-nowrap text-[12px]" onClick={()=>setCompact(v=>!v)} aria-expanded={!compact} aria-controls="demo-step-body" data-testid="button-tour-guidance">{compact?'Read guide':'Minimise'}</button>}
            <button type="button" className="demo-icon" onClick={close} aria-label="Skip tour" data-testid="button-tour-close"><X size={15} /></button>
          </div>
        </div>
        <div className="mt-3 flex gap-1" aria-hidden>
          {steps.map((s, i) => <span key={s.id} className="demo-pip" data-on={i <= index ? 'true' : 'false'} />)}
        </div>
        <h2 id="demo-step-title" ref={heading} tabIndex={-1} className="demo-serif mt-4 text-[24px] leading-[1.15] text-ink outline-none">{step.title}</h2>
        <div id="demo-step-body" aria-live="polite" hidden={compact&&step.kind!=='closing'}>
          {step.kind === 'closing' ? (
            <div className="mt-3 space-y-3 text-[15px] leading-[1.55] text-ink-2">
              {COLIVING ? <>
                <p>You have seen how residents share what they want and offer, and how the community team sees who is connecting. Pass the walkthrough to a colleague so they can try it themselves.</p>
                <p>Start with one house or one community gathering. Setup takes about a week. Your pilot is free.</p>
                <a className="demo-btn demo-btn-primary w-full" href="mailto:hello@dream.inc?subject=Dream%20for%20Linden%20Houses" data-testid="link-pilot-email"><Mail size={15} aria-hidden />hello@dream.inc</a>
                <CopyDemoLink testId={`button-copy-demo-link-${role}`} />
              </> : <>
                <p>Run a free pilot with one house or one event. Setup takes about a week, and we do most of it with you.</p>
                <a className="demo-btn demo-btn-primary w-full" href="mailto:hello@dream.inc?subject=Dream%20pilot" data-testid="link-pilot-email"><Mail size={15} aria-hidden />hello@dream.inc</a>
              </>}
              <button type="button" className="demo-btn w-full" onClick={switchPath} data-testid="button-tour-switch">Now see the {ROLE_INFO[other].label.toLowerCase()} side</button>
            </div>
          ) : (
            <p className="mt-2 text-[15px] leading-[1.55] text-ink-2">{step.body}</p>
          )}
          {step.kind === 'draft' && !COLIVING && <DraftPanel />}
          {offRoute && <button type="button" className="tlink mt-3 text-[13px]" onClick={() => nav(step.to!)}>Take me back to this step</button>}
          {!offRoute && missing && <p className="mt-3 text-[13px] text-ink-muted">This part of the page has not appeared yet. You can carry on with the tour.</p>}
        </div>
        </div>
        <div className="demo-card-foot">
          <button type="button" className="demo-btn" onClick={() => go(index - 1)} disabled={index === 0} data-testid="button-tour-back"><ArrowLeft size={15} aria-hidden />Back</button>
          {last
            ? <button type="button" className="demo-btn demo-btn-primary" onClick={close} data-testid="button-tour-finish">Finish</button>
            : <button type="button" className="demo-btn demo-btn-primary" onClick={() => go(index + 1)} data-testid="button-tour-next">Next<ArrowRight size={15} aria-hidden /></button>}
        </div>
        {!last && <button type="button" className="tlink mt-2 self-start text-[12px] text-ink-muted" onClick={close} data-testid="button-tour-skip">Skip tour</button>}
      </div>
    </>
  );
}
