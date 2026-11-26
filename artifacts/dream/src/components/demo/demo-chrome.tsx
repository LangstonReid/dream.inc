import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check, Compass, HelpCircle, RotateCcw, X } from 'lucide-react';
import { useStore } from '@/lib/store';
import { getEvents, getMatches, getThreads } from '@/lib/selectors';
import { activeMembership, currentAccount, patchAccount } from '@/lib/attendee/account';
import { cn } from '@/lib/utils';
import { DEMO_ADMIN_ENABLED, DEMO_START_PATH } from '@/lib/runtime-mode';
import { COLIVING, HELP, OPERATOR, ROLE_INFO, clearPackPractice, demoRoleFor, equivalentPath, markSeen, screenOf, setTour, startTour, tourSteps, useTour, type DemoRole } from './demo-config';
import { CopyDemoLink, DemoTour, DemoWelcome } from './demo-tour';
import { GuidePointer, type GuidePointerStep } from './guide-pointer';

const POINTER_STEP: GuidePointerStep = {
  id: 'suggested-introductions',
  target: '[data-tour="waiting-suggestion-accept"]',
  title: 'Suggested introductions',
  body: 'Review this suggestion, then press Next to accept it for this fictional community.',
  click: true,
};

function ensureRobots() {
  if (typeof document === 'undefined') return;
  let m = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (!m) { m = document.createElement('meta'); m.name = 'robots'; document.head.appendChild(m); }
  m.content = 'noindex, nofollow';
}

export function DemoChrome() {
  const { state, update, reset } = useStore();
  const nav = useNavigate();
  const { pathname, search } = useLocation();
  const tour = useTour();
  const [helpOpen, setHelpOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const helpId = useId();
  const guideRef = useRef<HTMLDivElement>(null);
  const role = demoRoleFor(pathname);
  const pointerFlag = COLIVING && new URLSearchParams(search).get('pointer') === '1';
  const pointerPage = role === 'organizer' && /^\/org\/events\/[^/]+$/.test(pathname)
    && new URLSearchParams(search).get('tab') === 'matches';
  const pointerKey = `${pathname}${search}`;
  const [pointerDismissedAt, setPointerDismissedAt] = useState<string | null>(null);
  const closePointer = () => setPointerDismissedAt(pointerKey);
  const leavePointer = () => {
    if (!pointerFlag) return;
    const next = new URLSearchParams(search);
    next.delete('pointer');
    nav(`${pathname}${next.size ? `?${next}` : ''}`, { replace: true });
  };
  const events = getEvents(state);
  const account = currentAccount(state);
  const routeId = pathname.match(/^\/org\/events\/([^/?]+)/)?.[1];
  const tokenEvent = pathname.startsWith('/i/') ? events.find((e) => e.token === pathname.split('/')[2]) : undefined;
  const activeId = (routeId && events.some((e) => e.id === routeId) ? routeId : undefined)
    ?? tokenEvent?.id
    ?? (role === 'attendee' ? activeMembership(account)?.eventId : undefined)
    ?? state.inviteEventId
    ?? events[0]?.id;
  const active = events.find((e) => e.id === activeId);
  const screen = screenOf(pathname, search);

  useEffect(() => { ensureRobots(); }, [pathname]);
  useEffect(() => { if (screen) markSeen(screen); }, [screen]);
  useEffect(() => { setHelpOpen(false); }, [pathname, search]);

  const switchRole = (to: DemoRole) => {
    if (to === role) return;
    if (COLIVING) setTour(t => ({ ...t, active: false, welcomed: true }));
    syncCommunity(activeId, to);
    nav(equivalentPath(pathname, search, to, activeId));
  };
  const syncCommunity = (id: string | undefined, nextRole?: DemoRole) => {
    if (!id) return;
    update((s) => {
      let next: typeof s = { ...s, inviteEventId: id };
      const acct = currentAccount(next);
      if (acct) next = patchAccount(next, acct.id, (a) => {
        const has = a.memberships.some((m) => m.eventId === id);
        const memberships = has || !a.memberships[0] ? a.memberships : [...a.memberships, { ...a.memberships[0], eventId: id }];
        return { ...a, memberships, activeEventId: id };
      });
      return nextRole ? { ...next, role: nextRole } : next;
    });
  };
  const chooseCommunity = (id: string) => {
    syncCommunity(id);
    const ev = events.find((e) => e.id === id);
    if (routeId && routeId !== 'new') nav(`/org/events/${id}${search}`);
    else if (pathname.startsWith('/i/') && ev?.token) nav(`/i/${ev.token}${search}`);
  };
  const onTourRole = (r: DemoRole) => syncCommunity(activeId, r);
  const threadId = getThreads(state).find(t=>account?.threadIds.includes(t.id)&&getMatches(state).find(m=>m.id===t.matchId)?.eventId===activeId)?.id;

  const info = ROLE_INFO[role];
  const checklist = Array.from(new Map(tourSteps(role, { eventId: activeId, token: active?.token, threadId }).filter((s) => s.screen).map((s) => [s.screen!, s])).values());
  const seenCount = checklist.filter((s) => tour.seen.includes(s.screen!)).length;

  return (
    <>
      <header className="demo-bar" data-testid="demo-role-ribbon">
        <div className="demo-bar-inner">
          <div className="demo-bar-id min-w-0">
            <p className="demo-kicker demo-kicker-light truncate" title={`${OPERATOR} · fictional · Viewing as ${info.persona}, ${info.personaRole.toLowerCase()}`}><span className="demo-dot" aria-hidden />{COLIVING ? (role === 'organizer' ? `${OPERATOR} · Community team: ${info.persona}` : `${OPERATOR} · ${info.first}, new resident`) : <>Demo · {info.first}, {info.personaRole.toLowerCase()}</>}</p>
            <p className="truncate text-[13px] text-[color:var(--demo-ink-soft)]" aria-live="polite" data-testid="text-role-value">{info.value}</p>
          </div>
          <div className="demo-roles" role="group" aria-label="Choose a view">
            {(['organizer', 'attendee'] as const).map((r) => (
              <button key={r} type="button" aria-pressed={role === r} onClick={() => switchRole(r)} className="demo-role" data-testid={`ribbon-role-${r}`}>
                <span className="font-semibold">{ROLE_INFO[r].label}</span>
                {ROLE_INFO[r].persona && <span className="demo-role-persona">{ROLE_INFO[r].persona}</span>}
              </button>
            ))}
            {DEMO_ADMIN_ENABLED&&<Link className="demo-role" to="/admin">Super Admin</Link>}
          </div>
          <div className="demo-bar-tools">
            <label className="sr-only" htmlFor="demo-community">{COLIVING ? 'Communities' : 'Community'}</label>
            <select id="demo-community" className="demo-select" value={activeId ?? ''} onChange={(e) => chooseCommunity(e.target.value)} data-testid="select-demo-community">
              {events.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            <div className="relative">
              <button type="button" className="demo-icon demo-icon-bar" aria-label="Help for this screen" aria-expanded={helpOpen} aria-controls={helpId} onClick={() => setHelpOpen((v) => !v)} data-testid="button-demo-help" disabled={!screen}>
                <HelpCircle size={17} />
              </button>
              {helpOpen && screen && (
                <div id={helpId} role="note" className="demo-pop demo-rise" onKeyDown={(e) => { if (e.key === 'Escape') setHelpOpen(false); }}>
                  <p className="demo-kicker">About this screen</p>
                  <p className="mt-2 text-[14px] leading-[1.55] text-ink-2">{HELP[screen]}</p>
                </div>
              )}
            </div>
            <a className="demo-exit" href={import.meta.env.BASE_URL}>Exit</a>
          </div>
        </div>
      </header>

      <div className="demo-guide" ref={guideRef} data-testid="role-switcher">
        {guideOpen && (
          <div className="demo-guide-panel demo-rise" role="dialog" aria-label="Demo guide" onKeyDown={(e) => { if (e.key === 'Escape') { setGuideOpen(false); guideRef.current?.querySelector<HTMLElement>('[data-testid="button-role-toggle"]')?.focus(); } }}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="demo-kicker">{info.label} screens</p>
                <p className="demo-serif mt-1 text-[22px] leading-tight text-ink">{seenCount} of {checklist.length} seen</p>
              </div>
              <button type="button" className="demo-icon" onClick={() => setGuideOpen(false)} aria-label="Close guide"><X size={15} /></button>
            </div>
            <ul className="mt-3 space-y-0.5">
              {checklist.map((s) => {
                const done = tour.seen.includes(s.screen!);
                return (
                  <li key={s.screen}>
                    <button type="button" className="demo-check" data-done={done ? 'true' : 'false'} disabled={!s.to}
                      onClick={() => { if (s.to) { nav(s.to); setGuideOpen(false); } }} data-testid={`button-guide-${s.screen}`}>
                      <span className="demo-check-box" aria-hidden>{done && <Check size={12} strokeWidth={3} />}</span>
                      <span className="flex-1 text-left">{s.title}</span>
                      <span className="sr-only">{done ? 'seen' : 'not seen yet'}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 grid gap-2 border-t border-line pt-3">
              {DEMO_ADMIN_ENABLED&&<><Link className="demo-btn" to="/admin" onClick={()=>setGuideOpen(false)}>Super Admin overview</Link><Link className="demo-btn" to="/admin/matching" onClick={()=>setGuideOpen(false)}>Super Admin matching desk</Link></>}
              <button type="button" className="demo-btn demo-btn-primary" onClick={() => { if(COLIVING)setTour(t=>({...t,welcomed:false,active:false}));else {onTourRole(role);startTour(role);} leavePointer(); setGuideOpen(false); }} data-testid="button-restart-tour"><RotateCcw size={14} aria-hidden />Restart {info.label.toLowerCase()} tour</button>
              <button type="button" className="demo-btn" onClick={() => { const o: DemoRole = role === 'attendee' ? 'organizer' : 'attendee'; onTourRole(o); startTour(o); leavePointer(); setGuideOpen(false); }}>Take the {ROLE_INFO[role === 'attendee' ? 'organizer' : 'attendee'].label.toLowerCase()} tour</button>
              {COLIVING && <CopyDemoLink testId="button-copy-demo-link-guide" />}
              <button type="button" className="tlink justify-self-start text-[12px]" onClick={() => { reset(); clearPackPractice(); setGuideOpen(false); nav(DEMO_START_PATH); }}>Reset fictional data</button>
            </div>
          </div>
        )}
        <button type="button" onClick={() => setGuideOpen((v) => !v)} aria-expanded={guideOpen} className={cn('demo-guide-toggle', guideOpen && 'is-open')} data-tour={COLIVING?'guide-origin':undefined} data-testid="button-role-toggle">
          <Compass size={16} aria-hidden />Guide<span className="demo-guide-count">{seenCount}/{checklist.length}</span>
        </button>
      </div>

      {!pointerFlag && <><DemoWelcome onRole={onTourRole} />
      <DemoTour eventId={activeId} token={active?.token} threadId={threadId} onRole={onTourRole} /></>}
      {pointerFlag && pointerPage && pointerDismissedAt !== pointerKey &&
        <GuidePointer key={pointerKey} step={POINTER_STEP} stepIndex={0} stepCount={1} onNext={closePointer} onClose={closePointer} />}
    </>
  );
}
