import { useCallback, useEffect, useId, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { HelpCircle } from 'lucide-react';
import { useStore } from '@/lib/store';
import { getEvents, getMatches, getThreads } from '@/lib/selectors';
import { activeMembership, currentAccount, patchAccount } from '@/lib/attendee/account';
import { DEMO_ADMIN_ENABLED } from '@/lib/runtime-mode';
import { COLIVING, HELP, OPERATOR, ROLE_INFO, demoRoleFor, equivalentPath, markSeen, screenOf, type DemoRole } from './demo-config';
import { DemoWelcome } from './demo-tour';
import { WalkthroughGuide } from './coliving-guide';

function ensureRobots() {
  if (typeof document === 'undefined') return;
  let m = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (!m) { m = document.createElement('meta'); m.name = 'robots'; document.head.appendChild(m); }
  m.content = 'noindex, nofollow';
}

export function DemoChrome() {
  const { state, update } = useStore();
  const nav = useNavigate();
  const { pathname, search } = useLocation();
  const [helpOpen, setHelpOpen] = useState(false);
  const helpId = useId();
  const role = demoRoleFor(pathname);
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const onTourRole = useCallback((r: DemoRole,scope?:string) => syncCommunity(scope??activeId, r), [activeId]);
  const threadId = getThreads(state).find(t=>account?.threadIds.includes(t.id)&&getMatches(state).find(m=>m.id===t.matchId)?.eventId===activeId)?.id;

  const info = ROLE_INFO[role];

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

      <DemoWelcome onRole={onTourRole} />
      <WalkthroughGuide eventId={activeId} token={active?.token} threadId={threadId} onRole={onTourRole}/>
    </>
  );
}
