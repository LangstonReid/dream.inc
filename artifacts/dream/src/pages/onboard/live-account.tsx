import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { OnboardFrame, PrimaryBar, StepHead } from '@/components/attendee/onboard-frame';
import { useStore } from '@/lib/store';
import { requireSupabase } from '@/lib/live/client';
import { membershipFromDraft } from '@/lib/attendee/account';
import { clearDraft } from '@/lib/attendee/draft';
import type { StepProps } from './types';

export function LiveAccountStep({ ev, draft, set, frame }: StepProps) {
  const { state, commit, refresh } = useStore();
  const userId = state.capture?.userId;
  const account = userId ? state.attendee.accounts[userId] : null;
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [verify, setVerify] = useState(false);
  const nav = useNavigate();
  const next = `/onboard?e=${encodeURIComponent(ev.id)}&resume=1`;
  const signin = `/signin?next=${encodeURIComponent(next)}`;
  const submit = async () => {
    setError(''); setBusy(true);
    try {
      const a = draft.account;
      if (!a.firstName.trim() || !a.lastName.trim()) throw new Error('Add your first and last name.');
      if (!account) {
        if (!/^\S+@\S+\.\S+$/.test(a.email)) throw new Error('Enter a valid email.');
        if (password.length < 8) throw new Error('Use at least 8 characters for your password.');
        const result = await requireSupabase().auth.signUp({ email: a.email.trim(), password, options: {
          data: { firstName: a.firstName.trim(), lastName: a.lastName.trim() },
          emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}signin?next=${encodeURIComponent(next)}`,
        } });
        if (result.error) throw result.error;
        setPassword(''); setVerify(true); return;
      }
      const fresh = membershipFromDraft(draft);
      await commit(s => ({ ...s, role: 'attendee', attendee: { sessionId: account.id, accounts: {
        [account.id]: { ...account, firstName: a.firstName.trim(), lastName: a.lastName.trim(),
          activeEventId: ev.id, memberships: [...account.memberships.filter(m => m.eventId !== ev.id), fresh] },
      } } }));
      await refresh();
      clearDraft(ev.id);
      nav('/profile', { replace: true });
    } catch (e) { setError(e instanceof Error ? e.message : 'We could not save your profile. Your answers are still on this device.'); }
    finally { setBusy(false); }
  };
  return <OnboardFrame {...frame} footer={<PrimaryBar label={busy ? 'Saving…' : account ? 'Save my profile' : 'Create account'} onClick={() => void submit()} disabled={busy || verify} />}>
    <StepHead title="Save your profile" sub={account ? `Signed in as ${account.email}. Your approved dreams and gives will be saved securely for ${ev.name}.` : 'Create your account so you can return to your profile on any device.'} />
    {account?.memberships.some(m => m.eventId === ev.id) && <p className="mb-5 rounded-xl bg-paper-2 p-3 text-[14px]">You already have a profile for this event. Saving replaces its dreams, gives, and profile links with the version you just approved.</p>}
    {verify ? <section className="card-flat p-5" role="status"><h2 className="h3 text-2xl">Check your email</h2><p className="mt-3">Confirm your email, then sign in to finish saving. Your answers remain in this browser until then.</p><Link to={signin} className="btn btn-accent mt-5">Sign in and finish</Link></section> :
    <form className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <div className="grid grid-cols-2 gap-3">{(['firstName','lastName'] as const).map(k => <label key={k} className="label" htmlFor={`acc-${k}`}>{k === 'firstName' ? 'First name' : 'Last name'}<input id={`acc-${k}`} className="field mt-1" autoComplete={k === 'firstName' ? 'given-name' : 'family-name'} value={draft.account[k]} onChange={e => set(d => ({ ...d, account: { ...d.account, [k]: e.target.value } }))} /></label>)}</div>
      {!account && <><label className="label" htmlFor="acc-email">Email<input id="acc-email" type="email" autoComplete="email" className="field mt-1" value={draft.account.email} onChange={e => set(d => ({ ...d, account: { ...d.account, email: e.target.value } }))} /></label>
      <label className="label" htmlFor="acc-pw">Password<input id="acc-pw" type="password" autoComplete="new-password" minLength={8} className="field mt-1" value={password} onChange={e => setPassword(e.target.value)} /><span className="caption mt-1 block">At least 8 characters. Managed securely by Supabase.</span></label>
      <Link to={signin} className="tlink text-[14px]">Already have an account? Sign in to finish</Link></>}
      <button type="submit" className="sr-only" disabled={busy}>Continue</button>
    </form>}
    {error && <p role="alert" className="mt-4 text-[14px] text-red-800">{error}</p>}
    <p className="caption mt-6">Only your approved profile, dreams, gives, and selected links are saved. Original background text and résumé files stay on this device. Matching is not enabled yet.</p>
  </OnboardFrame>;
}
