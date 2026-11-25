import { useState, type ReactNode } from 'react';
import { colivingDemo } from '@/lib/runtime-mode';
import { Link, useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { EventMark, Page } from '@/components/dream';
import { NoProfile, PortalShell, usePortal } from '@/components/attendee/portal-shell';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { useStore } from '@/lib/store';
import { getEvent, getEvents } from '@/lib/selectors';
import { patchAccount, removeAccount } from '@/lib/attendee/account';
import { deleteFile } from '@/lib/attendee/files';
import { isEmail } from '@/lib/attendee/validate';
import { cn } from '@/lib/utils';
import { liveEnabled, requireSupabase } from '@/lib/live/client';
import { authCallbackUrl } from '@/lib/live/auth-flow';
import { signOutEverywhere } from '@/lib/live/attendee-email-link';

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="card-flat p-5 sm:p-6">
      <h2 className="h3 text-[22px]">{title}</h2>
      {sub && <p className="mt-1 text-[14px] text-ink-muted">{sub}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Switch({ on, onChange, label, sub }: { on: boolean; onChange: (v: boolean) => void; label: string; sub?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-[52px] w-full items-center gap-4 rounded-xl px-1 text-left focus-visible:outline-2 focus-visible:outline-accent" data-testid={`switch-${label.toLowerCase().replace(/\s+/g, '-')}`}>
      <span className="flex-1">
        <span className="block text-[15px] text-ink">{label}</span>
        {sub && <span className="block text-[12px] text-ink-muted">{sub}</span>}
      </span>
      <span className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', on ? 'bg-accent' : 'bg-paper-3 ring-1 ring-inset ring-line-strong')}>
        <span className={cn('absolute top-1 h-5 w-5 rounded-full bg-paper shadow transition-transform', on ? 'translate-x-6' : 'translate-x-1')} />
      </span>
    </button>
  );
}

export default function Settings() {
  const { state, update, commit, retry } = useStore();
  const { account, event } = usePortal();
  const nav = useNavigate();
  const { toast } = useToast();
  const [name, setName] = useState({ first: account?.firstName ?? '', last: account?.lastName ?? '', email: account?.email ?? '' });
  const [nameErr, setNameErr] = useState<string | null>(null);
  const [pw, setPw] = useState({ next: '', confirm: '' });
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [showPasswordReset, setShowPasswordReset] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  if (!account || !event) return <NoProfile />;

  const patch = (fn: Parameters<typeof patchAccount>[2]) => update((s) => patchAccount(s, account.id, fn));
  const others = getEvents(state).filter((e) => e.active && !account.memberships.some((m) => m.eventId === e.id));

  return (
    <PortalShell event={event}>
      <Page className="mx-auto flex max-w-[680px] flex-col gap-4">
        <div className="mb-2">
          <p className="eyebrow">Settings</p>
          <h1 className="h2 mt-2">Your account</h1>
          <p className="mt-2 text-[14px] text-ink-muted">{liveEnabled ? 'Your approved profile and preferences are saved securely to your account.' : 'This preview keeps your account in this browser only.'}</p>
        </div>

        <Section title="Name and email">
          <form
            className="flex flex-col gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!name.first.trim() || !name.last.trim()) return setNameErr('First and last name are required.');
              if (!isEmail(name.email)) return setNameErr('Enter a valid email address.');
              const clash = Object.values(state.attendee.accounts).some((a) => a.id !== account.id && a.email.toLowerCase() === name.email.trim().toLowerCase());
              if (clash) return setNameErr('Another profile on this device uses that email.');
              setNameErr(null);
              try {
                if (liveEnabled) {
                  let emailChange = false;
                  if (name.email.trim() !== account.email) {
                    const result = await requireSupabase().auth.updateUser({ email: name.email.trim() }, {
                      emailRedirectTo:authCallbackUrl(window.location.origin,import.meta.env.BASE_URL,'/settings','email_change'),
                    });
                    if (result.error) throw result.error;
                    emailChange = true;
                  }
                  await commit(s => patchAccount(s, account.id, a => ({ ...a, firstName: name.first.trim(), lastName: name.last.trim() })));
                  toast({ title: 'Profile saved', description: emailChange ? 'Confirm the email change using the links Supabase sends. Your current sign-in email stays active until confirmation.' : undefined });
                } else {
                  patch((a) => ({ ...a, firstName: name.first.trim(), lastName: name.last.trim(), email: name.email.trim() }));
                  toast({ title: 'Saved on this device' });
                }
              } catch (error) { setNameErr(error instanceof Error ? error.message : 'Could not save your changes.'); }
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label" htmlFor="s-first">First name</label><input id="s-first" className="field" value={name.first} onChange={(e) => setName({ ...name, first: e.target.value })} data-testid="input-settings-first" /></div>
              <div><label className="label" htmlFor="s-last">Last name</label><input id="s-last" className="field" value={name.last} onChange={(e) => setName({ ...name, last: e.target.value })} data-testid="input-settings-last" /></div>
            </div>
            <div><label className="label" htmlFor="s-email">Email</label><input id="s-email" type="email" className="field" value={name.email} onChange={(e) => setName({ ...name, email: e.target.value })} data-testid="input-settings-email" /></div>
            {nameErr && <p className="text-[13px] text-[#9a2a20]" role="alert">{nameErr}</p>}
            <button type="submit" className="btn btn-ink self-start" data-testid="button-save-name">Save</button>
          </form>
        </Section>

        <Section title="Password" sub={liveEnabled ? 'Choose a new password for your account.' : 'Preview only. No password is saved or changed.'}>
          {!showPasswordReset ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              aria-expanded="false"
              aria-controls="password-reset-form"
              onClick={() => { setPwErr(null); setShowPasswordReset(true); }}
              data-testid="button-open-password-reset"
            >
              Reset password
            </button>
          ) : (
            <form
              id="password-reset-form"
            className="flex flex-col gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (pw.next.length < 8) return setPwErr('Use at least 8 characters.');
              if (pw.next !== pw.confirm) return setPwErr('The two passwords do not match.');
              setPwErr(null);
              if (liveEnabled) {
                const result = await requireSupabase().auth.updateUser({ password: pw.next });
                if (result.error) return setPwErr(result.error.message);
              }
              setPw({ next: '', confirm: '' });
              setShowPasswordReset(false);
              toast({ title: liveEnabled ? 'Password updated' : 'Password form accepted', description: liveEnabled ? undefined : 'Preview: nothing was saved or sent.' });
            }}
          >
            <div><label className="label" htmlFor="pw-new">New password</label><input id="pw-new" type="password" autoComplete="new-password" className="field" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} data-testid="input-new-password" /></div>
            <div><label className="label" htmlFor="pw-confirm">Confirm new password</label><input id="pw-confirm" type="password" autoComplete="new-password" className="field" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} data-testid="input-confirm-password" /></div>
            {pwErr && <p className="text-[13px] text-[#9a2a20]" role="alert">{pwErr}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn btn-outline self-start" data-testid="button-change-password">Confirm password reset</button>
              <button type="button" className="btn btn-ghost self-start" aria-controls="password-reset-form" onClick={() => { setPw({ next: '', confirm: '' }); setPwErr(null); setShowPasswordReset(false); }} data-testid="button-cancel-password-reset">Cancel</button>
            </div>
            </form>
          )}
        </Section>

        {!liveEnabled && <Section title="Connected Google account" sub="Preview: Google is never contacted.">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[15px] text-ink-2">{account.googleConnected ? `Connected as ${account.email} (preview)` : 'Not connected'}</p>
            <button className="btn btn-outline btn-sm" onClick={() => patch((a) => ({ ...a, googleConnected: !a.googleConnected }))} data-testid="button-toggle-google">
              {account.googleConnected ? 'Disconnect' : 'Connect (preview)'}
            </button>
          </div>
        </Section>}

        <Section title="Notifications" sub={liveEnabled ? 'Manage optional message emails in Messages. Required introduction notices are sent when your host introduces you.' : 'Preferences are saved, but this preview does not send email.'}>
          <Switch label="Email me on a new match" on={account.notify.newMatch} onChange={(v) => patch((a) => ({ ...a, notify: { ...a.notify, newMatch: v } }))} />
          {liveEnabled?<Link to="/messages" className="tlink block py-3">Message email preferences: unread for 10 minutes, at most once an hour</Link>:
            <Switch label="Email me on a new message" sub="When a message remains unread for 10 minutes" on={account.notify.newMessage} onChange={(v) => patch((a) => ({ ...a, notify: { ...a.notify, newMessage: v } }))} />}
        </Section>

        <Section title={colivingDemo?'Your communities':'Event memberships'}>
          <ul className="flex flex-col gap-2">
            {account.memberships.map((m) => {
              const ev = getEvent(state, m.eventId);
              if (!ev) return null;
              const current = m.eventId === account.activeEventId;
              return (
                <li key={m.eventId}>
                  <button type="button" onClick={() => { patch((a) => ({ ...a, activeEventId: m.eventId })); nav('/matches'); }} className={cn('flex min-h-[56px] w-full items-center gap-3 rounded-2xl border px-3 text-left focus-visible:outline-2 focus-visible:outline-accent', current ? 'border-accent' : 'border-line hover:bg-paper-2')} data-testid={`button-membership-${m.eventId}`}>
                    <EventMark event={ev} size={32} />
                    <span className="flex-1 text-[15px] text-ink">{ev.name}</span>
                    {current && <span className="flex items-center gap-1 text-[13px] text-accent"><Check size={14} /> Current</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          {others.length > 0 && (
            <div className="mt-4">
              <p className="text-[13px] text-ink-muted">Joining another event? Open its link and use the same email.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {others.map((e) => <Link key={e.id} to={`/i/${e.token}`} className="btn btn-ghost btn-sm">{e.name}</Link>)}
              </div>
            </div>
          )}
        </Section>

        <Section title="Session">
          <div className="flex flex-col gap-3 sm:flex-row">
            <button className="btn btn-outline" onClick={async () => { if (liveEnabled) { try { await retry(); } catch { return; } const result = await requireSupabase().auth.signOut({scope:'local'}); if (result.error) { toast({ title: 'Could not sign out', description: result.error.message }); return; } } else update((s) => ({ ...s, attendee: { ...s.attendee, sessionId: null } })); nav(`/i/${event.token}?welcome=1`); }} data-testid="button-logout">Log out on this device</button>
            {liveEnabled&&<button type="button" className="btn btn-outline" disabled={signingOut}
              onClick={async()=>{setSigningOut(true);try{await retry();await signOutEverywhere();nav('/signin',{replace:true});}
              catch(error){toast({title:error instanceof Error?error.message:'Could not sign out everywhere. Try again.'});}
              finally{setSigningOut(false);}}}>{signingOut?'Signing out…':'Sign out everywhere'}</button>}
            <button className="btn btn-ghost text-[#9a2a20]" onClick={() => setConfirmDelete(true)} data-testid="button-delete-account">Delete my profile</button>
          </div>
        </Section>

        <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <AlertDialogContent className="max-w-[440px] rounded-[20px] border-line bg-paper">
            <AlertDialogTitle className="h3">Delete your profile?</AlertDialogTitle>
            <AlertDialogDescription className="text-[15px] text-ink-muted">{liveEnabled ? 'This permanently deletes your account, saved event profiles, Dream and Give history, labels, embeddings and scores. Only anonymized match records remain. Transfer any organization you own before deleting. Local drafts and original background files on this device are not uploaded and are not removed by this action.' : 'This removes your dreams, gives, background, resume file, and conversations from this browser for every event. It cannot be undone.'}</AlertDialogDescription>
            <AlertDialogFooter>
              <AlertDialogCancel className="btn btn-outline">Keep it</AlertDialogCancel>
              <AlertDialogAction
                className="btn btn-ink"
                onClick={async () => {
                  if (liveEnabled) {
                    const result = await requireSupabase().rpc('dream_delete_account');
                    if (result.error) { toast({ title: 'Account not deleted', description: result.error.message }); return; }
                    await requireSupabase().auth.signOut();
                    nav('/'); return;
                  }
                  account.memberships.forEach((m) => m.profile.resume && void deleteFile(m.profile.resume.fileId));
                  const token = event.token;
                  update((s) => removeAccount(s, account.id));
                  nav(`/i/${token}?welcome=1`);
                }}
                data-testid="button-confirm-delete"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Page>
    </PortalShell>
  );
}
