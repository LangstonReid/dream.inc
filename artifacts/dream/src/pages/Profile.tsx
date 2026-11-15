import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '@/components/app-shell';
import { Avatar, Chip, Page } from '@/components/dream';
import { Switch } from '@/components/ui/switch';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { useStore } from '@/lib/store';
import { getMatches, getPerson, otherId } from '@/lib/selectors';
import { GIVE_CATEGORIES } from '@/data/types';

export default function Profile() {
  const { state, update, reset } = useStore();
  const { toast } = useToast();
  const nav = useNavigate();
  const [f, setF] = useState(state.me);
  const [confirm, setConfirm] = useState(false);
  const dirty = JSON.stringify(f) !== JSON.stringify(state.me);
  const passed = getMatches(state).filter((m) => state.passed.includes(m.id));

  const save = () => {
    update((s) => ({ ...s, me: { ...f, name: f.name.trim(), bio: f.bio.trim() } }));
    toast({ title: 'Profile saved', description: 'Your next matches will use the new version.' });
  };

  const notifyRows: { k: keyof typeof f.notify; label: string; sub: string }[] = [
    { k: 'text', label: 'Introductions by text', sub: 'A text when someone new is matched with you.' },
    { k: 'email', label: 'Messages by email', sub: 'A copy of every message you receive.' },
    { k: 'digest', label: 'Weekly digest', sub: 'One email on Mondays with what changed in your rooms.' },
  ];

  return (
    <AppShell>
      <Page className="mx-auto max-w-[720px]">
        <div className="flex items-center gap-4">
          <Avatar name={f.name || 'You'} size={64} />
          <div>
            <p className="eyebrow">Profile</p>
            <h1 className="mt-1 font-display text-[32px] leading-[1.1] tracking-[-0.025em] text-ink">{f.name || 'Your name'}</h1>
          </div>
        </div>

        <section className="card mt-10 p-6 sm:p-8">
          <h2 className="h3">About you</h2>
          <label htmlFor="pf-name" className="label mt-6">Name</label>
          <input id="pf-name" className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-testid="input-profile-name" />
          <label htmlFor="pf-bio" className="label mt-5">One line about you</label>
          <input id="pf-bio" className="field" maxLength={90} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} data-testid="input-profile-bio" />
          <label htmlFor="pf-phone" className="label mt-5">Mobile number</label>
          <input id="pf-phone" type="tel" className="field" placeholder="(617) 555 0143" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} data-testid="input-profile-phone" />
        </section>

        <section className="card mt-4 p-6 sm:p-8">
          <h2 className="h3">Your Dream</h2>
          <label htmlFor="pf-trying" className="label mt-6">Right now I'm trying to</label>
          <textarea id="pf-trying" rows={2} className="field" value={f.trying} onChange={(e) => setF({ ...f, trying: e.target.value })} data-testid="input-profile-trying" />
          <label htmlFor="pf-help" className="label mt-5">and the thing that would help most is</label>
          <textarea id="pf-help" rows={2} className="field" value={f.help} onChange={(e) => setF({ ...f, help: e.target.value })} data-testid="input-profile-help" />
        </section>

        <section className="card mt-4 p-6 sm:p-8">
          <h2 className="h3">Your Give</h2>
          <div className="mt-6 flex flex-wrap gap-2">
            {GIVE_CATEGORIES.map((c) => (
              <Chip key={c} active={f.giveCategory === c} onClick={() => setF({ ...f, giveCategory: c })} testId={`chip-profile-give-${c.toLowerCase()}`}>
                {c}
              </Chip>
            ))}
          </div>
          <label htmlFor="pf-give" className="label mt-5">What you can offer</label>
          <textarea id="pf-give" rows={3} className="field" value={f.giveText} onChange={(e) => setF({ ...f, giveText: e.target.value })} data-testid="input-profile-give" />
        </section>

        <section className="card mt-4 p-6 sm:p-8">
          <h2 className="h3">Notifications</h2>
          <ul className="mt-4 divide-y divide-line">
            {notifyRows.map((r) => (
              <li key={r.k} className="flex min-h-[64px] items-center justify-between gap-6 py-4">
                <label htmlFor={`nt-${r.k}`} className="cursor-pointer">
                  <span className="block text-[15px] font-medium text-ink">{r.label}</span>
                  <span className="block text-[13px] text-ink-muted">{r.sub}</span>
                </label>
                <Switch id={`nt-${r.k}`} checked={f.notify[r.k]} onCheckedChange={(v) => setF({ ...f, notify: { ...f.notify, [r.k]: v } })} data-testid={`switch-${r.k}`} />
              </li>
            ))}
          </ul>
        </section>

        {passed.length > 0 && (
          <section className="card mt-4 p-6 sm:p-8">
            <h2 className="h3">People you passed on</h2>
            <ul className="mt-4 divide-y divide-line">
              {passed.map((m) => {
                const p = getPerson(state, otherId(m));
                return (
                  <li key={m.id} className="flex min-h-[60px] items-center justify-between gap-4 py-3">
                    <span className="person-name text-[18px]">{p?.name}</span>
                    <button className="btn btn-outline btn-sm" onClick={() => update((s) => ({ ...s, passed: s.passed.filter((x) => x !== m.id) }))} data-testid={`button-undo-pass-${m.id}`}>
                      Undo
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <div className="sticky bottom-20 z-10 mt-6 flex items-center justify-end gap-3 rounded-full lg:bottom-6">
          {dirty && <span className="caption hidden sm:inline">Unsaved changes</span>}
          <button className="btn btn-outline bg-paper" disabled={!dirty} onClick={() => setF(state.me)} data-testid="button-discard">Discard</button>
          <button className="btn btn-ink" disabled={!dirty || f.name.trim().length < 2} onClick={save} data-testid="button-save-profile">Save changes</button>
        </div>

        <div className="mt-16 border-t border-line pt-6">
          <button className="tlink text-[14px] text-ink-muted" onClick={() => setConfirm(true)} data-testid="button-delete-account">Delete my account</button>
        </div>

        <AlertDialog open={confirm} onOpenChange={setConfirm}>
          <AlertDialogContent className="max-w-[440px] rounded-[20px] border-line bg-paper">
            <AlertDialogTitle className="h3">Delete your account?</AlertDialogTitle>
            <AlertDialogDescription className="text-[15px] text-ink-muted">Your Dream, Give, matches, and messages are removed from every event. Hosts see that you left. This demo resets to its starting data.</AlertDialogDescription>
            <AlertDialogFooter>
              <AlertDialogCancel className="btn btn-outline">Keep my account</AlertDialogCancel>
              <AlertDialogAction
                className="btn btn-ink"
                onClick={() => {
                  reset();
                  nav('/');
                }}
                data-testid="button-confirm-delete"
              >
                Delete account
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Page>
    </AppShell>
  );
}
