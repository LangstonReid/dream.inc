import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronUp } from 'lucide-react';
import { useStore, type Role } from '@/lib/store';
import { cn } from '@/lib/utils';
import { liveEnabled } from '@/lib/live/client';

const ATTENDEE_ROUTES = ['/i', '/onboard', '/home', '/matches', '/messages', '/profile', '/settings', '/impact'];

const ROLES: { id: Role; label: string; home: string }[] = [
  { id: 'attendee', label: 'Attendee', home: '/i/long-table' },
  { id: 'organizer', label: 'Organizer', home: '/org' },
  { id: 'admin', label: 'Super Admin', home: '/admin' },
];

export function RoleSwitcher() {
  const { state, update, reset } = useStore();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const { pathname } = useLocation();
  const current = ROLES.find((r) => r.id === state.role) ?? ROLES[0];
  if (liveEnabled || ATTENDEE_ROUTES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;

  return (
    <div className="fixed bottom-[76px] left-3 z-50 lg:bottom-4 lg:left-4" data-testid="role-switcher">
      {open && (
        <div className="card mb-2 w-[220px] p-2">
          <p className="eyebrow px-3 pb-1 pt-2">Dev view</p>
          {ROLES.map((r) => (
            <button
              key={r.id}
              className={cn('navlink w-full text-left', r.id === state.role && 'font-medium')}
              data-active={r.id === state.role ? 'true' : 'false'}
              onClick={() => {
                update((s) => ({ ...s, role: r.id }));
                setOpen(false);
                nav(r.home);
              }}
              data-testid={`button-role-${r.id}`}
            >
              {r.label}
            </button>
          ))}
          <div className="my-1 border-t border-line" />
          <button className="navlink w-full text-left text-ink-muted" onClick={() => { setOpen(false); nav('/'); }} data-testid="button-role-marketing">
            Marketing site
          </button>
          <button
            className="navlink w-full text-left text-ink-muted"
            onClick={() => {
              reset();
              setOpen(false);
              nav('/');
            }}
            data-testid="button-reset-demo"
          >
            Reset demo data
          </button>
        </div>
      )}
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-[36px] items-center gap-2 rounded-full border border-line bg-paper-2 py-1.5 pl-3 pr-2.5 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-muted shadow-paper transition-colors hover:border-line-strong hover:bg-paper-3 focus-visible:outline-2 focus-visible:outline-accent"
        data-testid="button-role-toggle"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-success" />
        {current.label}
        <ChevronUp size={13} className={cn(!open && 'rotate-180')} />
      </button>
    </div>
  );
}
