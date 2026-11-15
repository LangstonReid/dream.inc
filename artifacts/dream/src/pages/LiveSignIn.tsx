import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Page, Wordmark } from '@/components/dream';
import { requireSupabase } from '@/lib/live/client';
import { useStore } from '@/lib/store';

export default function LiveSignIn() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState<'signin' | 'signup' | 'recover' | 'reset'>(params.get('reset') === '1' ? 'reset' : 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const { refresh } = useStore();
  const nav = useNavigate();
  const rawNext = params.get('next') ?? '/org';
  const next = /^\/(?!\/|\\)/.test(rawNext) ? rawNext : '/org';
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(''); setMessage(''); setBusy(true);
    try {
      const db = requireSupabase();
      if (mode === 'recover') {
        const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}signin?reset=1` });
        if (error) throw error;
        setMessage('If this email has an account, a password reset link will arrive shortly.');
      } else if (mode === 'reset') {
        const { error } = await db.auth.updateUser({ password });
        if (error) throw error;
        setMessage('Password updated. You can now continue.'); setPassword(''); setMode('signin');
      } else if (mode === 'signup') {
        const { data, error } = await db.auth.signUp({ email: email.trim(), password,
          options: { data: { firstName: firstName.trim(), lastName: lastName.trim() },
            emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}signin?next=${encodeURIComponent(next)}` } });
        if (error) throw error;
        if (!data.session) setMessage('Check your email to confirm your account, then sign in here. Your account is not ready until you confirm it.');
        else { await refresh(); nav(next); }
      } else {
        const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        await refresh(); nav(next, { replace: true });
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not sign in. Please try again.'); }
    finally { setBusy(false); }
  };
  return <div className="dot-grid min-h-screen bg-paper"><header className="wrap flex h-[68px] items-center"><Wordmark /></header>
    <main className="flex justify-center px-6 pb-20 pt-12"><Page className="w-full max-w-[460px]"><div className="card card-lg p-7 sm:p-10">
      <p className="eyebrow">{mode === 'signup' ? 'Host your community' : 'Your account'}</p>
      <h1 className="h3 mt-3 text-[32px]">{mode === 'signup' ? 'Create your account' : mode === 'recover' ? 'Reset your password' : mode === 'reset' ? 'Choose a new password' : 'Welcome back.'}</h1>
      <form onSubmit={submit} className="mt-7 flex flex-col gap-4">
        {mode === 'signup' && <div className="grid grid-cols-2 gap-3">{(['First name','Last name'] as const).map((label,i) => <label key={label} className="label">{label}<input required className="field mt-1" autoComplete={i ? 'family-name' : 'given-name'} value={i ? lastName : firstName} onChange={e => (i ? setLastName : setFirstName)(e.target.value)} /></label>)}</div>}
        {mode !== 'reset' && <label className="label" htmlFor="live-email">Email<input id="live-email" type="email" autoComplete="email" required className="field mt-1" value={email} onChange={e => setEmail(e.target.value)} data-testid="input-email" /></label>}
        {mode !== 'recover' && <label className="label" htmlFor="live-password">Password<input id="live-password" type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} required minLength={8} className="field mt-1" value={password} onChange={e => setPassword(e.target.value)} data-testid="input-password" /></label>}
        {error && <p className="text-[14px] text-red-800" role="alert">{error}</p>}
        {message && <p className="rounded-xl bg-paper-2 p-3 text-[14px]" role="status">{message}</p>}
        <button className="btn btn-ink w-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'recover' ? 'Send reset link' : mode === 'reset' ? 'Update password' : 'Sign in'}</button>
      </form>
      <div className="mt-5 flex flex-col items-start gap-3 text-[14px]">
        <button className="tlink" onClick={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setError(''); setMessage(''); }}>{mode === 'signup' ? 'Already have an account? Sign in' : 'Hosting a community? Create an account'}</button>
        <button className="tlink" onClick={() => { setMode(mode === 'recover' ? 'signin' : 'recover'); setError(''); setMessage(''); }}>{mode === 'recover' ? 'Back to sign in' : 'Forgot your password?'}</button>
      </div>
      <p className="caption mt-7">Joining as an attendee? Use the invitation link your organizer shared.</p>
      <Link to="/" className="tlink mt-4 inline-block text-[13px]">Back to Dream</Link>
    </div></Page></main></div>;
}
