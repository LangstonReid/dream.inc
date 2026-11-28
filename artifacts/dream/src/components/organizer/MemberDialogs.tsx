import { useRef, useState, type ReactNode } from 'react';
import { Mail, RotateCw, UserMinus, UserPlus } from 'lucide-react';
import { Avatar } from '@/components/dream';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from '@/components/ui/alert-dialog';
import type { MemberProfile } from '@/lib/community-members';
import { colivingDemo, demoMode } from '@/lib/runtime-mode';

const dateFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
export function formatDate(v: string | null | undefined) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : dateFmt.format(d);
}

function Fact({ label, value, missing = 'Not recorded' }: { label: string; value: ReactNode; missing?: string }) {
  const empty = value === null || value === undefined || value === '';
  return (
    <div className="rounded-2xl border border-line bg-paper-2 px-4 py-3">
      <dt className="eyebrow">{label}</dt>
      <dd className={empty ? 'mt-1 text-[14px] text-ink-muted' : 'mt-1 text-[15px] font-medium tabular-nums text-ink'}>{empty ? missing : value}</dd>
    </div>
  );
}

function Entries({ title, entries, testId }: { title: string; entries: string[]; testId: string }) {
  const list = entries.map(e => e.trim()).filter(Boolean).slice(0, 3);
  return (
    <section aria-label={title} data-testid={testId}>
      <h3 className="eyebrow">{title}</h3>
      {list.length === 0 ? <p className="mt-2 text-[14px] text-ink-muted">Not shared</p> : (
        <ol className="mt-2 space-y-2">
          {list.map((t, i) => (
            <li key={i} className="flex gap-3 text-[14px] leading-relaxed text-ink-2">
              <span aria-hidden className="mt-0.5 font-mono text-[11px] text-ink-muted">{i + 1}</span>
              <span className="min-w-0 break-words">{t}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function safeLinks(links: Record<string, string> | undefined) {
  return Object.entries(links ?? {}).filter(([, v]) => {
    try { const u = new URL(v); return u.protocol === 'https:' || u.protocol === 'http:'; } catch { return false; }
  });
}

const STATUS: Record<string, string> = { invited: 'Invitation pending', onboarding: 'Onboarding', network: 'In the network' };

export function MemberProfileDialog({ profile, onClose, onRemove, onReinvite }: { profile: MemberProfile | null; onClose: () => void; onRemove: (p: MemberProfile) => void; onReinvite: (p: MemberProfile) => void }) {
  const [photoFailed, setPhotoFailed] = useState<string>();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const lastPersonId = useRef('');
  if (profile) lastPersonId.current = profile.person.id;
  const p = profile?.person;
  const invited = p?.status === 'invited';
  return (
    <Dialog open={!!profile} onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="z-[300] flex max-h-[88dvh] w-[calc(100vw-24px)] max-w-[620px] flex-col gap-0 overflow-hidden rounded-[20px] border-line bg-paper p-0" data-member-dialog data-testid="dialog-member-profile"
        onOpenAutoFocus={e => { e.preventDefault(); titleRef.current?.focus({ preventScroll: true }); }}
        onCloseAutoFocus={e => {
          e.preventDefault();
          if (document.querySelector('[role="alertdialog"][data-state="open"]')) return;
          const buttons = document.querySelectorAll<HTMLButtonElement>(`[data-testid="button-view-member-${CSS.escape(lastPersonId.current)}"]`);
          Array.from(buttons).find(button => button.getClientRects().length > 0)?.focus({ preventScroll: true });
        }}>
        {profile && p && (
          <>
            <div className="flex shrink-0 flex-col gap-4 border-b border-line p-6 pr-12 sm:flex-row sm:items-center sm:p-8 sm:pr-14">
              {profile.photoUrl && photoFailed !== profile.photoUrl
                ? <img src={profile.photoUrl} alt={`Photo of ${p.name}`} onError={() => setPhotoFailed(profile.photoUrl)} className="h-20 w-20 shrink-0 rounded-full border border-line object-cover" />
                : <Avatar name={p.name} size={80} />}
              <div className="min-w-0">
                <DialogTitle ref={titleRef} tabIndex={-1} className="h3 break-words outline-none" data-testid="text-member-name">{p.name}</DialogTitle>
                <DialogDescription className="mt-1 break-all text-[14px] text-ink-muted" data-testid="text-member-email">{p.email || 'Email not shared'}</DialogDescription>
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className={p.status === 'network' ? 'badge badge-success' : 'badge'}>{STATUS[p.status] ?? p.status}</span>
                  {profile.role && <span className="badge badge-soft capitalize">{profile.role === 'attendee' ? colivingDemo ? 'Resident' : 'Member' : profile.role}</span>}
                </div>
              </div>
            </div>
            <div className="flex min-h-0 flex-col gap-7 overflow-y-auto p-6 sm:p-8" data-testid="member-profile-scroll">
              {p.bio && <p className="text-[15px] text-ink-2">{p.bio}</p>}
              <div className="grid gap-6 sm:grid-cols-2">
                <Entries title="Dreams" entries={invited ? [] : p.dreamEntries ?? [p.dream]} testId="list-member-dreams" />
                <Entries title="Gives" entries={invited ? [] : p.giveEntries ?? [p.give]} testId="list-member-gives" />
              </div>
              <section aria-label="Membership">
                <h3 className="eyebrow">Membership</h3>
                <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Fact label="Invited" value={formatDate(profile.invitedAt)} />
                  <Fact label="Joined" value={formatDate(profile.joinedAt)} />
                  <Fact label="Last activity" value={formatDate(profile.lastActiveAt)} />
                </dl>
              </section>
              <section aria-label="Introductions">
                <h3 className="eyebrow">Introductions</h3>
                <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Fact label="Introductions" value={profile.matches} />
                  <Fact label="Dreams helped" value={profile.dreamsHelped} />
                  <Fact label="People helped" value={profile.helpedOthers} />
                </dl>
                <p className="caption mt-2">Counts are outcomes recorded in this community, not estimates.</p>
              </section>
              <section aria-label="Shared links">
                <h3 className="eyebrow">Shared links</h3>
                {safeLinks(profile.links).length === 0
                  ? <p className="mt-2 text-[14px] text-ink-muted">No optional links shared</p>
                  : <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
                      {safeLinks(profile.links).map(([k, v]) => <li key={k}><a className="tlink capitalize" href={v} target="_blank" rel="noopener noreferrer">{k}</a></li>)}
                    </ul>}
                <p className="caption mt-2">Private resume files and background text stay private and are not shown here.</p>
              </section>
              <div className="flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:justify-end">
                {profile.canRemove
                  ? <button className="btn btn-outline" onClick={() => onRemove(profile)} data-testid="button-remove-member"><UserMinus size={15} />Remove member</button>
                  : <p className="caption self-center sm:mr-auto">Organizers and hosts cannot be removed here.</p>}
                {profile.canReinvite && <button className="btn btn-ink" onClick={() => onReinvite(profile)} data-testid="button-reinvite-member"><RotateCw size={15} />{demoMode ? 'Resend invitation (demo)' : 'Resend invitation'}</button>}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmMember({ kind, profile, community, busy, onCancel, onConfirm }: { kind: 'remove' | 'reinvite' | null; profile: MemberProfile | null; community: string; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const p = profile?.person;
  return (
    <AlertDialog open={!!kind && !!p} onOpenChange={v => { if (!v && !busy) onCancel(); }}>
      <AlertDialogContent className="z-[300] max-w-[460px] rounded-[20px] border-line bg-paper" data-member-dialog data-testid={`dialog-confirm-${kind}`}>
        {kind === 'remove' && p && <>
          <AlertDialogTitle className="h3">Remove {p.name} from {community}?</AlertDialogTitle>
          <AlertDialogDescription className="text-[15px] text-ink-muted">This removes their access to this community only. Their Dream account and any other communities they belong to stay as they are, and past introductions and messages are kept in the history.</AlertDialogDescription>
        </>}
        {kind === 'reinvite' && p && <>
          <AlertDialogTitle className="h3">Resend the invitation?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="text-[15px] text-ink-muted">
              <p>The invitation to {community} goes to:</p>
              <p className="mt-2 flex items-center gap-2 rounded-xl bg-paper-2 px-3 py-2 text-ink"><Mail size={15} /><span className="break-all">{p.name}{p.email ? `, ${p.email}` : ''}</span></p>
              {demoMode && <p className="mt-2">This is a demo, so no email is sent.</p>}
            </div>
          </AlertDialogDescription>
        </>}
        <AlertDialogFooter>
          <AlertDialogCancel className="btn btn-outline" disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction className="btn btn-ink" disabled={busy} onClick={e => { e.preventDefault(); onConfirm(); }} data-testid="button-confirm-member-action">
            {busy ? 'Working' : kind === 'remove' ? 'Remove from community' : demoMode ? 'Resend (no email in demo)' : 'Send invitation'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function InviteMemberDialog({ open, onOpenChange, busy, onInvite }: { open: boolean; onOpenChange: (v: boolean) => void; busy: boolean; onInvite: (name: string, email: string) => Promise<boolean> }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const valid = name.trim().length >= 1 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  return (
    <Dialog open={open} onOpenChange={v => { if (!busy) { onOpenChange(v); if (!v) { setName(''); setEmail(''); } } }}>
      <DialogContent className="z-[300] w-[calc(100vw-24px)] max-w-[460px] rounded-[20px] border-line bg-paper p-6 sm:p-8" data-member-dialog data-testid="dialog-invite-member">
        <DialogTitle className="h3">Invite a <em>member</em></DialogTitle>
        <DialogDescription className="text-[14px] text-ink-muted">{demoMode ? 'In this demo the invitation is tracked as pending. No email is sent.' : 'They get an email with a link to join. The invitation shows as pending until they accept.'}</DialogDescription>
        <form className="flex flex-col gap-4" onSubmit={async e => { e.preventDefault(); if (!valid || busy) return; if (await onInvite(name.trim(), email.trim())) { setName(''); setEmail(''); } }}>
          <div><label className="label" htmlFor="invite-name">Name</label><input id="invite-name" required className="field" value={name} onChange={e => setName(e.target.value)} autoComplete="off" data-testid="input-invite-name" /></div>
          <div><label className="label" htmlFor="invite-email">Email</label><input id="invite-email" type="email" required className="field" value={email} onChange={e => setEmail(e.target.value)} autoComplete="off" data-testid="input-invite-email" /></div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn btn-outline" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</button>
            <button type="submit" className="btn btn-ink" disabled={!valid || busy} data-testid="button-send-invite"><UserPlus size={15} />{busy ? 'Saving' : demoMode ? 'Add invitation (no email)' : 'Send invitation'}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
